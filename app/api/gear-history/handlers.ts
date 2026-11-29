import { authenticate, json, apiError, ApiError } from '../access';
import { getDb } from '../catches/db';
import { readCombination, type CombinationRow } from '../gear/storage';
import combinationHistoryByGearSql from '../../sql/gear/combination-history-by-gear.sql?raw';
import combinationHistoryBySetSql from '../../sql/gear/combination-history-by-set.sql?raw';
import combinationHistoryBySignatureSql from '../../sql/gear/combination-history-by-signature.sql?raw';
import combinationHistoryBySpeciesSql from '../../sql/gear/combination-history-by-species.sql?raw';
import searchCombinationHistorySql from '../../sql/gear/search-combination-history.sql?raw';

export async function GET(req: Request) {
  try {
    const user = await authenticate(req),
      q = new URL(req.url).searchParams;
    const where: string[] = [],
      args: (string | number)[] = [user.userId];
    for (const [key, clause] of [
      ['gearId', combinationHistoryByGearSql],
      ['setId', combinationHistoryBySetSql],
    ] as const) {
      if (!q.has(key)) continue;
      const id = Number(q.get(key));
      if (!Number.isSafeInteger(id) || id <= 0)
        throw new ApiError(400, '検索条件を確認してください。');
      where.push(clause);
      args.push(id);
    }
    for (const [key, clause, max] of [
      ['species', combinationHistoryBySpeciesSql, 80],
    ] as const) {
      if (!q.get(key)) continue;
      if (q.get(key)!.length > max)
        throw new ApiError(400, '検索条件が長すぎます。');
      where.push(clause);
      args.push(q.get(key)!);
    }
    if (q.has('combinationId')) {
      const id = Number(q.get('combinationId'));
      if (!Number.isSafeInteger(id) || id <= 0)
        throw new ApiError(400, '組み合わせを確認してください。');
      where.push(combinationHistoryBySignatureSql);
      args.push(id, user.userId);
    }
    const offset = Number(q.get('offset') || 0);
    if (!Number.isSafeInteger(offset) || offset < 0)
      throw new ApiError(400, 'ページを確認してください。');
    const rows = await getDb()
      .prepare(
        searchCombinationHistorySql.replace('{{filters}}', () =>
          where.join('\n'),
        ),
      )
      .bind(...args, offset)
      .all<CombinationRow>();
    return json({
      items: rows.results.slice(0, 50).map((r) => ({
        ...readCombination(r),
        id: r.id,
        catchId: r.catch_id,
        date: r.date,
      })),
      more: rows.results.length > 50,
    });
  } catch (e) {
    return apiError(e);
  }
}
