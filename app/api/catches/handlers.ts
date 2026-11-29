import type { Catch, Created } from '../../../lib/api/generated/types.gen';
import { readJson } from '../../../server/input';
import { vCreateCatchBody } from '../../../lib/api/generated/valibot.gen';
import {
  combinationsInput,
  combinationStatements,
  readCombination,
  type CombinationRow,
} from '../gear/storage';
import { visibilityInput } from './location-privacy';
import { approximateArea } from '../../location-privacy';
import { positionInput, rememberSpot, positionStatement } from './positions';
import { getDb, parseCatch } from './db';
import {
  authenticate,
  ensureProfile,
  json,
  apiError,
  ApiError,
} from '../access';
import { initializePhotoStorage } from './photo-storage';
import insertCatchFishSql from '../../sql/catches/insert-catch-fish.sql?raw';
import insertCatchSql from '../../sql/catches/insert-catch.sql?raw';
import listAllCatchCombinationsSql from '../../sql/catches/list-all-catch-combinations.sql?raw';
import listAllCatchFishSql from '../../sql/catches/list-all-catch-fish.sql?raw';
import listAllCatchPhotosSql from '../../sql/catches/list-all-catch-photos.sql?raw';
import listCatchesWithLikesSql from '../../sql/catches/list-catches-with-likes.sql?raw';
import listVisibleCatchPositionsSql from '../../sql/catches/list-visible-catch-positions.sql?raw';

type CatchRow = Omit<
  Catch,
  | 'fish'
  | 'photos'
  | 'photoIds'
  | 'position'
  | 'locationVisibility'
  | 'locationHidden'
  | 'publicArea'
  | 'combinations'
  | 'liked'
> & {
  liked: number;
  location_visibility: Catch['locationVisibility'];
  public_latitude: number | null;
  public_longitude: number | null;
  guest_public?: unknown;
  method?: unknown;
};

function groupByCatch<T extends { catch_id: number }>(rows: T[]) {
  const groups = new Map<number, T[]>();
  for (const row of rows) {
    const group = groups.get(row.catch_id);
    if (group) group.push(row);
    else groups.set(row.catch_id, [row]);
  }
  return groups;
}

export async function GET(req: Request) {
  try {
    const user = await authenticate(req),
      db = getDb();
    // Advance the first inventory on normal visits, without blocking viewing on
    // maintenance, incomplete inventory, or R2 availability.
    try {
      await initializePhotoStorage();
    } catch (error) {
      if (!(error instanceof ApiError))
        console.error('Photo inventory will resume on the next request', error);
    }
    // One D1 response avoids repeating the binding's response decoding and
    // tracing setup for each part of the same list. D1 batches also read these
    // related rows in a single transaction.
    const [r, fish, photos, positions, combinations] = (await db.batch([
      db.prepare(listCatchesWithLikesSql).bind(user.userId),
      db.prepare(listAllCatchFishSql),
      db.prepare(listAllCatchPhotosSql),
      db.prepare(listVisibleCatchPositionsSql).bind(user.userId),
      db.prepare(listAllCatchCombinationsSql),
    ])) as [
      D1Result<CatchRow>,
      D1Result<{
        id: number;
        catch_id: number;
        species: string;
        count: number;
        length: number | null;
        sort_order: number;
      }>,
      D1Result<{ id: number; catch_id: number; species: string | null }>,
      D1Result<{
        catch_id: number;
        spot_id: number | null;
        latitude: number;
        longitude: number;
        source: NonNullable<Catch['position']>['source'];
      }>,
      D1Result<CombinationRow>,
    ];
    const fishByCatch = groupByCatch(fish.results),
      photosByCatch = groupByCatch(photos.results),
      combinationsByCatch = groupByCatch(combinations.results),
      positionsByCatch = new Map(
        positions.results.map((position) => [position.catch_id, position]),
      );
    return json(
      r.results.map((row): Catch => {
        const catchId = Number(row.id),
          rows = fishByCatch.get(catchId) || [],
          fallback = [
            {
              id: 0,
              catch_id: Number(row.id),
              species: String(row.species),
              count: Number(row.count),
              length: row.length == null ? null : Number(row.length),
              sort_order: 0,
            },
          ],
          catchFish = rows.length ? rows : fallback,
          catchPhotos = (photosByCatch.get(catchId) || []).map((p) => ({
            id: p.id,
            species: p.species || catchFish[0].species,
          }));
        const p = positionsByCatch.get(catchId);
        const {
          location_visibility,
          public_latitude,
          public_longitude,
          guest_public: _retiredGuestPublic,
          method: _retiredMethod,
          ...shared
        } = row;
        const own = row.owner_id === user.userId,
          hidden = !own && location_visibility === 'private';
        return {
          ...shared,
          location: hidden ? '' : row.location,
          locationVisibility: location_visibility,
          locationHidden: hidden,
          publicArea:
            location_visibility === 'area' &&
            public_latitude != null &&
            public_longitude != null
              ? {
                  latitude: public_latitude,
                  longitude: public_longitude,
                  radius: 8000,
                }
              : null,
          position: p
            ? {
                latitude: p.latitude,
                longitude: p.longitude,
                source: own ? p.source : 'map',
                ...(own ? { spotId: p.spot_id } : {}),
              }
            : null,
          combinations: (combinationsByCatch.get(catchId) || []).map(
            readCombination,
          ),
          liked: !!row.liked,
          fish: catchFish.map(({ id, species, count, length }) => ({
            id,
            species,
            count,
            length,
          })),
          photos: catchPhotos,
          photoIds: catchPhotos.map((p) => p.id),
        };
      }),
    );
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: Request) {
  try {
    const user = await authenticate(req),
      body = (await readJson(req, vCreateCatchBody)) as Record<string, unknown>,
      v = parseCatch(body);
    if (!v) return json({ error: '入力内容を確認してください。' }, 400);
    const combinations = await combinationsInput(
      body.combinations,
      user.userId,
      v.fish.map((f) => f.species),
    );
    const visibility = visibilityInput(body),
      position = await positionInput(body, user.userId);
    await ensureProfile(user);
    const spotId = position
      ? await rememberSpot(position, v.location, user.userId)
      : null;
    const area =
      visibility === 'area' && position ? approximateArea(position) : null;
    const db = getDb(),
      first = v.fish[0],
      r = await db
        .prepare(insertCatchSql)
        .bind(
          v.date,
          v.location,
          first.species,
          first.count,
          first.length,
          v.memo,
          new Date().toISOString(),
          user.userId,
          visibility,
          area?.latitude ?? null,
          area?.longitude ?? null,
        )
        .run(),
      id = Number(r.meta.last_row_id);
    await db.batch([
      ...combinationStatements(id, combinations),
      ...v.fish.map((fish, index) =>
        db
          .prepare(insertCatchFishSql)
          .bind(id, fish.species, fish.count, fish.length, index),
      ),
      ...(position ? [positionStatement(id, position, spotId)] : []),
    ]);
    return json<Created>({ id }, 201);
  } catch (e) {
    return apiError(e);
  }
}
