import { getUser, sameOrigin, type AppUser } from '../auth';
import { getDb } from './catches/db';

export const privateHeaders = {
  'Cache-Control': 'private, no-store',
  Vary: 'Cookie, Authorization',
};

export function json<T = unknown>(value: T, status = 200) {
  return Response.json(value, { status, headers: privateHeaders });
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function authenticate(req?: Request): Promise<AppUser> {
  const user = await getUser(req);
  if (!user) throw new ApiError(401, 'ログインしてください。');
  if (req && !['GET', 'HEAD'].includes(req.method)) {
    if (!sameOrigin(req)) {
      throw new ApiError(403, 'この操作はサイト内から行ってください。');
    }
  }
  return user;
}

export function apiError(error: unknown) {
  if (error instanceof ApiError)
    return json({ error: error.message }, error.status);
  if (error instanceof SyntaxError)
    return json({ error: '入力内容を確認してください。' }, 400);
  console.error('Fishing log request failed', error);
  return json(
    { error: '読み込み・保存に失敗しました。もう一度お試しください。' },
    500,
  );
}

export type { Profile } from '../../lib/api/generated/types.gen';
import type { Profile } from '../../lib/api/generated/types.gen';
import createProfileIfMissingSql from '../sql/create-profile-if-missing.sql?raw';
import findCatchOwnerSql from '../sql/find-catch-owner.sql?raw';
import findProfileSql from '../sql/find-profile.sql?raw';

export async function ensureProfile(user: AppUser): Promise<Profile> {
  const db = getDb();
  const name = Array.from(user.fullName?.trim() || '釣り人')
    .slice(0, 50)
    .join('');
  await db.prepare(createProfileIfMissingSql).bind(user.userId, name, '').run();
  return (await db.prepare(findProfileSql).bind(user.userId).first<Profile>())!;
}

export async function ownedCatch(id: number, userId: string) {
  const row = await getDb()
    .prepare(findCatchOwnerSql)
    .bind(id)
    .first<{ owner_id: string | null }>();
  if (!row) throw new ApiError(404, '記録が見つかりません。');
  if (row.owner_id !== userId)
    throw new ApiError(403, '自分の記録だけ変更できます。');
}
