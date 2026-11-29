import { authenticate, json, apiError } from '../../access';
import { getDb } from '../../catches/db';
import findProfileSql from '../../../sql/find-profile.sql?raw';

export async function GET(
  req: Request,
  ctx: { params: Promise<{ userId: string }> },
) {
  try {
    await authenticate(req);
    const { userId } = await ctx.params;
    const profile = await getDb().prepare(findProfileSql).bind(userId).first();
    return profile
      ? json(profile)
      : json({ error: 'プロフィールが見つかりません。' }, 404);
  } catch (e) {
    return apiError(e);
  }
}
