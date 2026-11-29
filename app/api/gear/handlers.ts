import { readJson } from '../../../server/input';
import { vCreateGearBody } from '../../../lib/api/generated/valibot.gen';
import { authenticate, ensureProfile, json, apiError } from '../access';
import { getDb } from '../catches/db';
import { gearInput, ownGear } from './storage';
import { gearLimits } from '../../gear';
import createGearSql from '../../sql/gear/create-gear.sql?raw';

export async function GET(req: Request) {
  try {
    const user = await authenticate(req);
    return json(await ownGear(user.userId));
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: Request) {
  try {
    const user = await authenticate(req),
      v = gearInput(await readJson(req, vCreateGearBody));
    await ensureProfile(user);
    const r = await getDb()
      .prepare(createGearSql)
      .bind(
        user.userId,
        v.kind,
        v.name,
        v.manufacturer,
        v.model,
        v.spec,
        v.memo,
        Number(v.favorite),
        Number(v.retired),
        user.userId,
        gearLimits.items,
      )
      .run();
    if (!r.meta.changes)
      return json({ error: '道具は1000点まで登録できます。' }, 400);
    return json({ id: Number(r.meta.last_row_id), ...v }, 201);
  } catch (e) {
    return apiError(e);
  }
}
