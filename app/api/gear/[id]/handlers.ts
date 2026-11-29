import { readJson } from '../../../../server/input';
import { vUpdateGearBody } from '../../../../lib/api/generated/valibot.gen';
import { authenticate, json, apiError } from '../../access';
import { getDb } from '../../catches/db';
import { gearInput } from '../storage';
import { validId } from '../../catches/photos';
import updateGearSql from '../../../sql/gear/update-gear.sql?raw';

export async function PUT(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await authenticate(req),
      id = validId((await ctx.params).id),
      v = gearInput(await readJson(req, vUpdateGearBody));
    if (!id) return json({ error: '道具が見つかりません。' }, 404);
    const r = await getDb()
      .prepare(updateGearSql)
      .bind(
        v.kind,
        v.name,
        v.manufacturer,
        v.model,
        v.spec,
        v.memo,
        Number(v.favorite),
        Number(v.retired),
        id,
        user.userId,
      )
      .run();
    return r.meta.changes
      ? json({ id, ...v })
      : json({ error: '道具が見つかりません。' }, 404);
  } catch (e) {
    return apiError(e);
  }
}
