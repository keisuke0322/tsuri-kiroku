import { authenticate, ensureProfile, json, apiError } from '../../../access';
import { getDb } from '../../db';
import { validId } from '../../photos';
import deleteUserCatchLikeSql from '../../../../sql/catches/delete-user-catch-like.sql?raw';
import findOwnedCatchIdSql from '../../../../sql/catches/find-owned-catch-id.sql?raw';
import getCatchLikeStatusSql from '../../../../sql/catches/get-catch-like-status.sql?raw';
import insertCatchLikeSql from '../../../../sql/catches/insert-catch-like.sql?raw';

async function change(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
  liked: boolean,
) {
  try {
    const user = await authenticate(req),
      id = validId((await ctx.params).id);
    if (!id) return json({ error: '記録が見つかりません。' }, 400);
    const db = getDb();
    if (!(await db.prepare(findOwnedCatchIdSql).bind(id).first()))
      return json({ error: '記録が見つかりません。' }, 404);
    await ensureProfile(user);
    await db
      .prepare(liked ? insertCatchLikeSql : deleteUserCatchLikeSql)
      .bind(id, user.userId)
      .run();
    const state = await db
      .prepare(getCatchLikeStatusSql)
      .bind(id, user.userId, id)
      .first<{ likeCount: number; liked: number }>();
    return json({ likeCount: state!.likeCount, liked: !!state!.liked });
  } catch (e) {
    return apiError(e);
  }
}

export const PUT = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  change(req, ctx, true);
export const DELETE = (
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) => change(req, ctx, false);
