import type { Spot } from '../../../lib/api/generated/types.gen';
import { getDb } from '../catches/db';
import { authenticate, json, apiError } from '../access';
import listOwnedSpotsSql from '../../sql/spots/list-owned-spots.sql?raw';

export async function GET(req: Request) {
  try {
    const user = await authenticate(req),
      rows = await getDb()
        .prepare(listOwnedSpotsSql)
        .bind(user.userId)
        .all<Spot>();
    return json(
      rows.results.map((row) => ({ ...row, favorite: !!row.favorite })),
    );
  } catch (e) {
    return apiError(e);
  }
}
