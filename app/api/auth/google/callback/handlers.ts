import {
  authConfig,
  authHeaders,
  cookie,
  readCookie,
  randomToken,
  tokenHash,
  verifyGoogleIdToken,
  SESSION_SECONDS,
} from '../../../../auth';
import { getDb } from '../../../catches/db';
import consumeOauthTransactionSql from '../../../../sql/auth/consume-oauth-transaction.sql?raw';
import createProfileIfMissingSql from '../../../../sql/create-profile-if-missing.sql?raw';
import createSessionSql from '../../../../sql/auth/create-session.sql?raw';
import deleteExpiredOrReplacedSessionsSql from '../../../../sql/auth/delete-expired-or-replaced-sessions.sql?raw';

export async function GET(req: Request) {
  const config = authConfig(),
    responseHeaders = new Headers(authHeaders);
  responseHeaders.append('Set-Cookie', cookie('oauth', '', 0));
  try {
    const url = new URL(req.url),
      state = url.searchParams.get('state');
    if (
      url.origin !== config.origin ||
      !state ||
      !/^[a-f0-9]{64}$/.test(state) ||
      state !== readCookie(req.headers, 'oauth')
    )
      throw Error('Invalid state');
    const now = Math.floor(Date.now() / 1000),
      db = getDb();
    const transaction = await db
      .prepare(consumeOauthTransactionSql)
      .bind(await tokenHash(state), now)
      .first<{ verifier: string; nonce: string }>();
    if (
      !transaction ||
      url.searchParams.has('error') ||
      !url.searchParams.get('code')
    )
      throw Error('Expired or cancelled login');
    if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET)
      throw Error('Missing configuration');
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.GOOGLE_CLIENT_ID,
        client_secret: config.GOOGLE_CLIENT_SECRET,
        code: url.searchParams.get('code')!,
        code_verifier: transaction.verifier,
        grant_type: 'authorization_code',
        redirect_uri: config.origin + '/api/auth/google/callback',
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error('Code exchange failed');
    const tokens = (await response.json()) as { id_token?: string };
    if (!tokens.id_token) throw Error('Missing identity');
    const user = await verifyGoogleIdToken(tokens.id_token, transaction.nonce),
      session = randomToken();
    const oldSession = readCookie(req.headers, 'session');
    await db.batch([
      db
        .prepare(createProfileIfMissingSql)
        .bind(user.userId, user.fullName, ''),
      db
        .prepare(deleteExpiredOrReplacedSessionsSql)
        .bind(now, await tokenHash(oldSession)),
      db
        .prepare(createSessionSql)
        .bind(await tokenHash(session), user.userId, now + SESSION_SECONDS),
    ]);
    responseHeaders.append(
      'Set-Cookie',
      cookie('session', session, SESSION_SECONDS),
    );
    responseHeaders.set('Location', config.origin + '/');
    return new Response(null, { status: 303, headers: responseHeaders });
  } catch {
    // Never log the authorization code, cookies, tokens, or Google's error body.
    console.error('Google login callback failed');
    responseHeaders.set('Location', config.origin + '/?login_error=1');
    return new Response(null, { status: 303, headers: responseHeaders });
  }
}
