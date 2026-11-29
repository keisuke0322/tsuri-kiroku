import { readJson } from '../../../../server/input';
import { vUpdateCatchBody } from '../../../../lib/api/generated/valibot.gen';
import {
  combinationsInput,
  combinationStatements,
  readCombination,
  type CombinationRow,
} from '../../gear/storage';
import { visibilityInput, visibilityStatement } from '../location-privacy';
import { positionInput, rememberSpot, positionStatement } from '../positions';
import { getDb, parseCatch } from '../db';
import { validId } from '../photos';
import { deleteCatchPhotos, retryPhotoCleanup } from '../photo-storage';
import { authenticate, ownedCatch, json, apiError } from '../../access';
import deleteCatchFishSql from '../../../sql/catches/delete-catch-fish.sql?raw';
import deleteCatchLikesSql from '../../../sql/catches/delete-catch-likes.sql?raw';
import deleteCatchPhotosSql from '../../../sql/catches/delete-catch-photos.sql?raw';
import deleteCatchSql from '../../../sql/catches/delete-catch.sql?raw';
import findFeaturedPhotoIdSql from '../../../sql/catches/find-featured-photo-id.sql?raw';
import insertCatchFishSql from '../../../sql/catches/insert-catch-fish.sql?raw';
import listCatchCombinationsSql from '../../../sql/catches/list-catch-combinations.sql?raw';
import listCatchPhotosSql from '../../../sql/catches/list-catch-photos.sql?raw';
import updateCatchSql from '../../../sql/catches/update-catch.sql?raw';
import updatePhotoSpeciesSql from '../../../sql/catches/update-photo-species.sql?raw';

export async function PUT(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await authenticate(req),
      id = validId((await ctx.params).id);
    if (!id) return json({ error: '記録が見つかりません。' }, 400);
    await ownedCatch(id, user.userId);
    const body = (await readJson(req, vUpdateCatchBody)) as Record<
        string,
        unknown
      >,
      v = parseCatch(body);
    if (!v) return json({ error: '入力内容を確認してください。' }, 400);
    let combinations = await combinationsInput(
      body.combinations,
      user.userId,
      v.fish.map((f) => f.species),
    );
    if (combinations === undefined) {
      const rows = await getDb()
        .prepare(listCatchCombinationsSql)
        .bind(id)
        .all<CombinationRow>();
      combinations = rows.results.map(readCombination).map((c) => ({
        ...c,
        species: c.species.filter((s) => v.fish.some((f) => f.species === s)),
      }));
    }
    visibilityInput(body);
    const position = await positionInput(body, user.userId);
    const db = getDb(),
      photos = await db
        .prepare(listCatchPhotosSql)
        .bind(id)
        .all<{ id: number; species: string | null }>();
    const assignments = new Map<number, string>();
    if (Array.isArray(body.photoAssignments))
      for (const raw of body.photoAssignments) {
        if (!raw || typeof raw !== 'object')
          return json({ error: '写真の魚種を確認してください。' }, 400);
        const p = raw as Record<string, unknown>,
          photoId = Number(p.photoId),
          species = String(p.species || '').trim();
        if (
          !Number.isInteger(photoId) ||
          !v.fish.some((f) => f.species === species) ||
          assignments.has(photoId)
        )
          return json({ error: '写真の魚種を確認してください。' }, 400);
        assignments.set(photoId, species);
      }
    if (v.legacy)
      for (const photo of photos.results)
        assignments.set(photo.id, v.fish[0].species);
    if (
      photos.results.some((photo) => !assignments.has(photo.id)) ||
      [...assignments.keys()].some(
        (photoId) => !photos.results.some((p) => p.id === photoId),
      )
    )
      return json({ error: 'すべての写真に魚種を設定してください。' }, 400);
    const requestedFeatured =
      body.featuredPhotoId == null ? null : Number(body.featuredPhotoId);
    if (
      requestedFeatured !== null &&
      (!Number.isInteger(requestedFeatured) ||
        !photos.results.some((p) => p.id === requestedFeatured))
    )
      return json({ error: '代表写真を確認してください。' }, 400);
    const featured = v.legacy
        ? ((
            await db
              .prepare(findFeaturedPhotoIdSql)
              .bind(id)
              .first<{ id: number | null }>()
          )?.id ?? null)
        : requestedFeatured,
      first = v.fish[0];
    const statements = [
      ...combinationStatements(id, combinations),
      db.prepare(deleteCatchFishSql).bind(id),
      ...v.fish.map((fish, index) =>
        db
          .prepare(insertCatchFishSql)
          .bind(id, fish.species, fish.count, fish.length, index),
      ),
      ...photos.results.map((photo) =>
        db
          .prepare(updatePhotoSpeciesSql)
          .bind(assignments.get(photo.id), photo.id, id),
      ),
      db
        .prepare(updateCatchSql)
        .bind(
          v.date,
          v.location,
          first.species,
          first.count,
          first.length,
          v.memo,
          featured,
          id,
          user.userId,
        ),
    ];
    if (position !== undefined) {
      const spotId = position
        ? await rememberSpot(position, v.location, user.userId)
        : null;
      statements.push(positionStatement(id, position, spotId));
    }
    const privacy = await visibilityStatement(id, body, position);
    if (privacy) statements.push(privacy);
    await db.batch(statements);
    return json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}

export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await authenticate(req),
      id = validId((await ctx.params).id);
    if (!id) return json({ error: '記録が見つかりません。' }, 400);
    await ownedCatch(id, user.userId);
    const db = getDb();
    await deleteCatchPhotos(id);
    await db.batch([
      db.prepare(deleteCatchLikesSql).bind(id),
      db.prepare(deleteCatchPhotosSql).bind(id),
      db.prepare(deleteCatchSql).bind(id, user.userId),
    ]);
    await retryPhotoCleanup();
    return json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}
