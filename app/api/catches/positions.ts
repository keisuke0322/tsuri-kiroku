import { getDb } from './db';
import { ApiError } from '../access';
import { parsePosition, type Position } from '../../fishing-position';
import createSpotSql from '../../sql/spots/create-spot.sql?raw';
import deleteCatchPositionSql from '../../sql/catches/delete-catch-position.sql?raw';
import findMatchingSpotIdSql from '../../sql/spots/find-matching-spot-id.sql?raw';
import findOwnedSpotIdSql from '../../sql/spots/find-owned-spot-id.sql?raw';
import upsertCatchPositionSql from '../../sql/catches/upsert-catch-position.sql?raw';

export async function positionInput(
  body: Record<string, unknown>,
  userId: string,
): Promise<Position | null | undefined> {
  if (!Object.hasOwn(body, 'position')) return undefined; // Older clients keep existing snapshots.
  if (body.position === null) return null;
  const position = parsePosition(body.position);
  if (!position) throw new ApiError(400, '地図上の位置を確認してください。');
  if (
    position.spotId != null &&
    !(await getDb()
      .prepare(findOwnedSpotIdSql)
      .bind(position.spotId, userId)
      .first())
  )
    throw new ApiError(403, '自分の釣り場だけ選択できます。');
  return position;
}

export async function rememberSpot(
  position: Position,
  name: string,
  userId: string,
) {
  if (position.spotId != null) return position.spotId;
  const db = getDb(),
    old = await db
      .prepare(findMatchingSpotIdSql)
      .bind(userId, name, position.latitude, position.longitude)
      .first<{ id: number }>();
  if (old) return old.id;
  const result = await db
    .prepare(createSpotSql)
    .bind(userId, name, position.latitude, position.longitude)
    .run();
  return Number(result.meta.last_row_id);
}

export function positionStatement(
  id: number,
  position: Position | null,
  spotId: number | null,
) {
  const db = getDb();
  return position
    ? db
        .prepare(upsertCatchPositionSql)
        .bind(
          id,
          spotId,
          position.latitude,
          position.longitude,
          position.source,
        )
    : db.prepare(deleteCatchPositionSql).bind(id);
}
