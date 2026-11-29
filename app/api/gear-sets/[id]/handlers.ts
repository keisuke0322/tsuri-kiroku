import { readJson } from '../../../../server/input';
import { vUpdateGearSetBody } from '../../../../lib/api/generated/valibot.gen';
import { authenticate, json, apiError } from '../../access';
import { getDb } from '../../catches/db';
import { setInput } from '../../gear/storage';
import { validId } from '../../catches/photos';
import findOwnedSetIdSql from '../../../sql/gear/find-owned-set-id.sql?raw';
import updateGearSetSql from '../../../sql/gear/update-gear-set.sql?raw';

export async function PUT(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await authenticate(req),
      id = validId((await ctx.params).id);
    if (!id) return json({ error: 'セットが見つかりません。' }, 404);
    const owned = await getDb()
      .prepare(findOwnedSetIdSql)
      .bind(id, user.userId)
      .first();
    if (!owned) return json({ error: 'セットが見つかりません。' }, 404);
    const v = await setInput(
      await readJson(req, vUpdateGearSetBody),
      user.userId,
    );
    const r = await getDb()
      .prepare(updateGearSetSql)
      .bind(
        v.name,
        v.targetSpecies,
        v.method,
        JSON.stringify(v.gear),
        Number(v.favorite),
        Number(v.retired),
        id,
        user.userId,
      )
      .run();
    return r.meta.changes
      ? json({ id, ...v })
      : json({ error: 'セットが見つかりません。' }, 404);
  } catch (e) {
    return apiError(e);
  }
}
