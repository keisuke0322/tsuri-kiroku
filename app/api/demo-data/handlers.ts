import { env } from 'cloudflare:workers';
import { authenticate, apiError, ApiError, json } from '../access';
import { getDb } from '../catches/db';
import { deleteCatchPhotos } from '../catches/photo-storage';
import countDemoCatchesSql from '../../sql/demo/count-demo-catches.sql?raw';
import createDemoCatchSql from '../../sql/demo/create-demo-catch.sql?raw';
import createDemoFishSql from '../../sql/demo/create-demo-fish.sql?raw';
import createDemoLikeSql from '../../sql/demo/create-demo-like.sql?raw';
import createDemoProfileSql from '../../sql/demo/create-demo-profile.sql?raw';
import deleteDemoCatchLikesSql from '../../sql/demo/delete-demo-catch-likes.sql?raw';
import deleteDemoCatchesSql from '../../sql/demo/delete-demo-catches.sql?raw';
import deleteUnusedDemoProfileSql from '../../sql/demo/delete-unused-demo-profile.sql?raw';
import findDataMigrationSql from '../../sql/demo/find-data-migration.sql?raw';
import listDemoCatchIdsSql from '../../sql/demo/list-demo-catch-ids.sql?raw';
import recordDataMigrationSql from '../../sql/demo/record-data-migration.sql?raw';

const batchName = 'demo-catches-20260923';
const owners = [
  'demo-20260923-umi',
  'demo-20260923-nagi',
  'demo-20260923-sora',
];
const ownerParameters = owners.map(() => '?').join(',');

export async function canManageDemo(userId: string) {
  return (
    userId === (env as unknown as { DEMO_OWNER_ID?: string }).DEMO_OWNER_ID
  );
}

async function check(req: Request) {
  const user = await authenticate(req);
  if (!(await canManageDemo(user.userId)))
    throw new ApiError(403, 'サイト所有者だけが操作できます。');
  return user;
}

async function summary() {
  const db = getDb();
  return {
    count: (await db
      .prepare(countDemoCatchesSql.replace('{{owners}}', () => ownerParameters))
      .bind(...owners)
      .first<{ count: number }>())!.count,
    initialized: !!(await db
      .prepare(findDataMigrationSql)
      .bind(batchName)
      .first()),
  };
}

export async function GET(req: Request) {
  try {
    await check(req);
    return json(await summary());
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: Request) {
  try {
    const user = await check(req),
      db = getDb();
    const now = new Date(),
      today = new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
    const samples: [number, string, number, string, number][] = [
      [0, 'シロギス', 8, '三浦海岸', 3],
      [1, 'アジ', 15, '横浜の堤防', 2],
      [2, 'シロギス', 5, '館山の砂浜', 1],
      [3, 'サバ', 6, '横須賀の堤防', 3],
      [4, 'シロギス', 10, '湘南の砂浜', 0],
      [5, 'アジ', 12, '木更津の堤防', 2],
      [6, 'メバル', 2, '横浜の堤防', 1],
      [8, 'アジ', 7, '三崎の堤防', 3],
      [12, 'カサゴ', 3, '横須賀の堤防', 0],
      [18, 'サバ', 9, '木更津の堤防', 2],
      [25, 'シロギス', 4, '館山の砂浜', 1],
      [35, 'メバル', 1, '三崎の堤防', 0],
    ];
    const statements = owners.map((id, i) =>
      db
        .prepare(createDemoProfileSql)
        .bind(
          id,
          ['海辺の釣り人（デモ）', 'なぎさ（デモ）', 'そら（デモ）'][i],
          '表示確認用の架空のプロフィールです。釣果・場所・いいねはすべてダミーデータです。',
          batchName,
        ),
    );
    samples.forEach(([days, species, count, location, likes], i) => {
      const date = new Date(Date.parse(today + 'T00:00:00Z') - days * 86400000)
        .toISOString()
        .slice(0, 10);
      const posted = new Date(now.getTime() - days * 86400000).toISOString();
      statements.push(
        db
          .prepare(createDemoCatchSql)
          .bind(
            date,
            location,
            species,
            count,
            '【ダミーデータ】表示確認用の架空の釣果です。実際の釣況ではありません。',
            posted,
            owners[i % 3],
            batchName,
          ),
      );
      statements.push(
        db.prepare(createDemoFishSql).bind(posted, owners[i % 3]),
      );
      for (let j = 0; j < likes; j++)
        statements.push(
          db
            .prepare(createDemoLikeSql)
            .bind(owners[j], posted, owners[i % 3], batchName),
        );
    });
    statements.push(
      db.prepare(recordDataMigrationSql).bind(batchName, user.userId),
    );
    await db.batch(statements);
    return json(await summary());
  } catch (e) {
    return apiError(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await check(req),
      db = getDb();
    const records = await db
      .prepare(listDemoCatchIdsSql.replace('{{owners}}', () => ownerParameters))
      .bind(...owners)
      .all<{ id: number }>();
    for (const record of records.results) await deleteCatchPhotos(record.id);
    // Exact dedicated demo identities: real user records are never selected.
    const result = await db.batch([
      db
        .prepare(
          deleteDemoCatchLikesSql.replace('{{owners}}', () => ownerParameters),
        )
        .bind(...owners),
      db
        .prepare(
          deleteDemoCatchesSql.replace('{{owners}}', () => ownerParameters),
        )
        .bind(...owners),
      ...owners.map((id) =>
        db.prepare(deleteUnusedDemoProfileSql).bind(id, id, id),
      ),
      db.prepare(recordDataMigrationSql).bind(batchName, user.userId),
    ]);
    return json({ deleted: result[1].meta.changes, ...(await summary()) });
  } catch (e) {
    return apiError(e);
  }
}
