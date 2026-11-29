import { env } from 'cloudflare:workers';
import { ApiError } from '../access';
import { getDb } from './db';
import { getBucket } from './photos';
import deleteDeletingObjectSql from '../../sql/photos/delete-deleting-object.sql?raw';
import deletePhotoByKeySql from '../../sql/photos/delete-photo-by-key.sql?raw';
import finishInventorySql from '../../sql/photos/finish-inventory.sql?raw';
import hasUnseenInventoryObjectSql from '../../sql/photos/has-unseen-inventory-object.sql?raw';
import inventoryObjectValuesSql from '../../sql/photos/inventory-object-values.sql?raw';
import listCatchObjectKeysSql from '../../sql/photos/list-catch-object-keys.sql?raw';
import listPendingDeletionKeysSql from '../../sql/photos/list-pending-deletion-keys.sql?raw';
import listUnseenInventoryKeysSql from '../../sql/photos/list-unseen-inventory-keys.sql?raw';
import markCatchPhotosDeletingSql from '../../sql/photos/mark-catch-photos-deleting.sql?raw';
import markObjectDeletingSql from '../../sql/photos/mark-object-deleting.sql?raw';
import readInventoryStatusSql from '../../sql/photos/read-inventory-status.sql?raw';
import readOwnerUsedBytesSql from '../../sql/photos/read-owner-used-bytes.sql?raw';
import readStorageSettingsSql from '../../sql/photos/read-storage-settings.sql?raw';
import replaceDeletedFeaturedPhotoSql from '../../sql/photos/replace-deleted-featured-photo.sql?raw';
import reserveUploadSql from '../../sql/photos/reserve-upload.sql?raw';
import updateInventoryCursorSql from '../../sql/photos/update-inventory-cursor.sql?raw';
import updateInventoryObjectSql from '../../sql/photos/update-inventory-object.sql?raw';
import updateStorageLimitsSql from '../../sql/photos/update-storage-limits.sql?raw';
import upsertInventoryObjectsSql from '../../sql/photos/upsert-inventory-objects.sql?raw';

type Settings = {
  initialized: number;
  maintenance: number;
  inventory_cursor: string | null;
  global_limit_bytes: number;
  user_limit_bytes: number;
};

export const PHOTO_FILE_LIMIT = 8 * 1024 * 1024;
const INVENTORY_FINISH = '__reconcile__';
const inventoryPending = () =>
  new ApiError(
    503,
    '既存写真の保存容量を集計しています。釣果の文字情報は保存できます。しばらくしてから写真を追加してください。',
  );

function storageLimit(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  if (
    !/^(0|[1-9][0-9]*)$/.test(value) ||
    !Number.isSafeInteger(Number(value))
  ) {
    throw new ApiError(
      503,
      '写真の容量上限の設定に問題があるため、写真を追加できません。管理者にお問い合わせください。写真の閲覧・削除と、写真なしの釣果登録は引き続き利用できます。',
    );
  }
  return Number(value);
}

/** Bounded, resumable inventory of the entire bound bucket (including orphans).
 * Each request stays below the free Worker's subrequest budget. Progress is
 * persisted in D1; concurrent scans use compare-and-set to advance the cursor.
 * No upload writes to R2 until every page and legacy reference is accounted for. */
export async function initializePhotoStorage() {
  const db = getDb();
  const settings = await db.prepare(readStorageSettingsSql).first<Settings>();
  if (settings?.maintenance)
    throw new ApiError(
      503,
      '写真の保存容量をメンテナンス中です。写真なしの釣果登録・閲覧・削除は引き続き利用できます。',
    );
  if (settings?.initialized) return;
  const bucket = getBucket();
  const cursor = settings?.inventory_cursor ?? null;
  if (cursor !== INVENTORY_FINISH) {
    const page = await bucket.list({ cursor: cursor ?? undefined, limit: 200 });
    // At most 14 D1 statements (75 bindings each) for 200 objects; batching
    // individual INSERTs would exceed the free plan's 50-query invocation limit.
    const statements: D1PreparedStatement[] = [];
    for (let i = 0; i < page.objects.length; i += 15) {
      const objects = page.objects.slice(i, i + 15);
      const values = objects
        .map(() => inventoryObjectValuesSql.trim())
        .join(',');
      statements.push(
        db
          .prepare(upsertInventoryObjectsSql.replace('{{rows}}', () => values))
          .bind(
            ...objects.flatMap((object) => [
              object.key,
              object.key,
              object.key,
              object.size,
              new Date().toISOString(),
            ]),
          ),
      );
    }
    if (statements.length) await db.batch(statements);
    await db
      .prepare(updateInventoryCursorSql)
      .bind(page.truncated ? page.cursor : INVENTORY_FINISH, cursor)
      .run();
    if (page.objects.length || page.truncated) throw inventoryPending();
  }
  // Missing legacy objects must not consume the conservative 8MiB placeholder.
  // Bounded HEAD checks also resume safely after a transient service failure.
  const unseen = await db
    .prepare(listUnseenInventoryKeysSql)
    .all<{ object_key: string }>();
  for (const row of unseen.results) {
    const object = await bucket.head(row.object_key);
    await db
      .prepare(updateInventoryObjectSql)
      .bind(object?.size ?? 0, row.object_key)
      .run();
  }
  if (await db.prepare(hasUnseenInventoryObjectSql).first())
    throw inventoryPending();
  await db.prepare(finishInventorySql).bind(INVENTORY_FINISH).run();
}

export async function reservePhoto(
  key: string,
  ownerId: string,
  catchId: number,
  bytes: number,
) {
  const globalLimit = storageLimit(
    env.PHOTO_STORAGE_GLOBAL_LIMIT_BYTES,
    8000000000,
  );
  const userLimit = storageLimit(env.PHOTO_STORAGE_USER_LIMIT_BYTES, 100000000);
  const db = getDb();
  try {
    // D1 batch is atomic: another Worker cannot change the limits between
    // applying this request's configuration and the reservation trigger check.
    await db.batch([
      db
        .prepare(updateStorageLimitsSql)
        .bind(globalLimit, userLimit, globalLimit, userLimit),
      db
        .prepare(reserveUploadSql)
        .bind(key, ownerId, catchId, bytes, new Date().toISOString()),
    ]);
  } catch (error) {
    const reason = String(error);
    if (reason.includes('photo_global_limit'))
      throw new ApiError(
        413,
        `サイト全体の写真保存容量（${globalLimit / 1000000000}GB）に達するため、写真を追加できません。写真の閲覧・削除と、写真なしの釣果登録は引き続き利用できます。`,
      );
    if (reason.includes('photo_user_limit'))
      throw new ApiError(
        413,
        `あなたの写真保存容量（${userLimit / 1000000}MB）に達するため、写真を追加できません。不要な写真を削除してください。写真なしの釣果登録は引き続き利用できます。`,
      );
    if (reason.includes('photo_count_limit'))
      throw new ApiError(400, '写真は1件につき6枚までです。');
    if (reason.includes('photo_catch_unavailable'))
      throw new ApiError(
        409,
        '記録を削除中、または削除済みです。写真を追加できません。',
      );
    if (reason.includes('photo_storage_not_ready'))
      throw new ApiError(
        503,
        '写真の保存容量を確認中です。しばらくしてから写真を追加してください。',
      );
    throw error;
  }
}

/** Only called after put has settled. Retain the charged row until R2 deletion
 * succeeds; retries are idempotent and cannot give a still-stored object free space. */
export async function discardPhoto(key: string) {
  const db = getDb();
  await db.prepare(markObjectDeletingSql).bind(key).run();
  await getBucket().delete(key);
  await db.batch([
    db.prepare(replaceDeletedFeaturedPhotoSql).bind(key, key),
    db.prepare(deletePhotoByKeySql).bind(key),
    db.prepare(deleteDeletingObjectSql).bind(key),
  ]);
}

/** Retry failed R2/DB cleanups on subsequent mutations. Reserved rows are NOT
 * swept: an active writer may still own them. See the maintenance procedure. */
export async function retryPhotoCleanup() {
  const rows = await getDb()
    .prepare(listPendingDeletionKeysSql)
    .all<{ object_key: string }>();
  for (const row of rows.results) {
    try {
      await discardPhoto(row.object_key);
    } catch (error) {
      console.error('Photo cleanup will be retried', error);
    }
  }
}

export async function deleteCatchPhotos(id: number) {
  const db = getDb();
  // Serialize against new reservations and attachment via the D1 triggers.
  await db.prepare(markCatchPhotosDeletingSql).bind(id).run();
  const rows = await db
    .prepare(listCatchObjectKeysSql)
    .bind(id)
    .all<{ object_key: string }>();
  for (const row of rows.results) await discardPhoto(row.object_key);
  // Pending writers remain charged, then attachment fails and they self-clean.
}

export async function photoStorageSummary(ownerId: string) {
  const db = getDb();
  const settings = await db
    .prepare(readInventoryStatusSql)
    .first<{ initialized: number }>();
  const usage = await db
    .prepare(readOwnerUsedBytesSql)
    .bind(ownerId)
    .first<{ used_bytes: number }>();
  return {
    usedBytes: usage?.used_bytes ?? 0,
    limitBytes: storageLimit(env.PHOTO_STORAGE_USER_LIMIT_BYTES, 100000000),
    initialized: !!settings?.initialized,
  };
}
