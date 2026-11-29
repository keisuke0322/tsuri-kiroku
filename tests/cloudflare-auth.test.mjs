import * as hono from 'hono';
import * as scalar from '@scalar/hono-api-reference';
import { routeFacade } from './api-harness.mjs';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import * as jose from 'jose';
import * as valibot from 'valibot';
import { readSql } from '../scripts/read-sql.mjs';

const enableForeignKeysSql = readSql(
  new URL('./sql/common/enable-foreign-keys.sql', import.meta.url),
);
const beginSql = readSql(new URL('./sql/common/begin.sql', import.meta.url));
const commitSql = readSql(new URL('./sql/common/commit.sql', import.meta.url));
const rollbackSql = readSql(
  new URL('./sql/common/rollback.sql', import.meta.url),
);
const countSessionsSql = readSql(
  new URL('./sql/auth/count-sessions.sql', import.meta.url),
);
const expireOauthTransactionsSql = readSql(
  new URL('./sql/auth/expire-oauth-transactions.sql', import.meta.url),
);
const readProfileDisplayNameSql = readSql(
  new URL('./sql/auth/read-profile-display-name.sql', import.meta.url),
);
const findSessionByHashSql = readSql(
  new URL('./sql/auth/find-session-by-hash.sql', import.meta.url),
);
const countCatchesSql = readSql(
  new URL('./sql/auth/count-catches.sql', import.meta.url),
);
const listCatchesSql = readSql(
  new URL('./sql/common/list-catches.sql', import.meta.url),
);
const listCatchFishSql = readSql(
  new URL('./sql/auth/list-catch-fish.sql', import.meta.url),
);
const findCatchLengthSql = readSql(
  new URL('./sql/auth/find-catch-length.sql', import.meta.url),
);
const findFeaturedPhotoIdSql = readSql(
  new URL('./sql/auth/find-featured-photo-id.sql', import.meta.url),
);
const listCatchColumnsSql = readSql(
  new URL('./sql/common/list-catch-columns.sql', import.meta.url),
);
const findPhotoSpeciesSql = readSql(
  new URL('./sql/auth/find-photo-species.sql', import.meta.url),
);
const countLikesSql = readSql(
  new URL('./sql/auth/count-likes.sql', import.meta.url),
);
const findCatchLatitudeSql = readSql(
  new URL('./sql/auth/find-catch-latitude.sql', import.meta.url),
);
const findCatchLocationLabelSql = readSql(
  new URL('./sql/auth/find-catch-location-label.sql', import.meta.url),
);
const countSpotsSql = readSql(
  new URL('./sql/auth/count-spots.sql', import.meta.url),
);
const findCatchPositionSql = readSql(
  new URL('./sql/auth/find-catch-position.sql', import.meta.url),
);
const findCatchSql = readSql(
  new URL('./sql/auth/find-catch.sql', import.meta.url),
);
const clearPublicCoordinatesSql = readSql(
  new URL('./sql/auth/clear-public-coordinates.sql', import.meta.url),
);
const countCatchCombinationsSql = readSql(
  new URL('./sql/auth/count-catch-combinations.sql', import.meta.url),
);
const countCatchFishSql = readSql(
  new URL('./sql/auth/count-catch-fish.sql', import.meta.url),
);
const expireSessionsSql = readSql(
  new URL('./sql/auth/expire-sessions.sql', import.meta.url),
);

const sql = new DatabaseSync(':memory:');
sql.exec(enableForeignKeysSql);
for (const f of (await readdir('drizzle'))
  .filter((f) => f.endsWith('.sql'))
  .sort())
  sql.exec(await readFile('drizzle/' + f, 'utf8'));
const db = {
  prepare(query) {
    let args = [];
    const s = {
      bind(...v) {
        args = v;
        return s;
      },
      async execute() {
        return sql.prepare(query).columns().length ? s.all() : s.run();
      },
      async first() {
        return sql.prepare(query).get(...args) || null;
      },
      async all() {
        return { results: sql.prepare(query).all(...args) };
      },
      async run() {
        const r = sql.prepare(query).run(...args);
        return {
          meta: {
            changes: Number(r.changes),
            last_row_id: Number(r.lastInsertRowid),
          },
        };
      },
    };
    return s;
  },
  async batch(statements) {
    sql.exec(beginSql);
    try {
      const results = [];
      for (const s of statements) results.push(await s.execute());
      sql.exec(commitSql);
      return results;
    } catch (e) {
      sql.exec(rollbackSql);
      throw e;
    }
  },
};
const { privateKey, publicKey } = await jose.generateKeyPair('RS256');
const jwk = await jose.exportJWK(publicKey);
jwk.kid = 'test';
jwk.alg = 'RS256';
const localKeys = jose.createLocalJWKSet({ keys: [jwk] });
let incoming = new Headers(),
  idToken = '',
  exchangeRequests = 0,
  failExchange = false;
const env = {
  DB: db,
  APP_ORIGIN: 'https://test.example',
  GOOGLE_CLIENT_ID: 'test-client',
  GOOGLE_CLIENT_SECRET: 'test-secret',
};
const objects = new Map();
env.BUCKET = {
  async list() {
    return {
      objects: [...objects].map(([key, b]) => ({ key, size: b.length })),
      truncated: false,
    };
  },
  async head(k) {
    return objects.has(k) ? { size: objects.get(k).length } : null;
  },
  async put(k, b) {
    objects.set(k, new Uint8Array(b));
  },
  async get(k) {
    return objects.has(k) ? { body: objects.get(k) } : null;
  },
  async delete(keys) {
    for (const k of Array.isArray(keys) ? keys : [keys]) objects.delete(k);
  },
};
const context = vm.createContext({
  Error,
  SyntaxError,
  console,
  Response,
  Request,
  Headers,
  URL,
  URLSearchParams,
  File,
  FormData,
  crypto,
  Uint8Array,
  TextEncoder,
  AbortSignal,
  btoa,
  fetch: async (url, init) => {
    assert.equal(url, 'https://oauth2.googleapis.com/token');
    assert.equal(init.method, 'POST');
    assert.ok(init.body.get('code_verifier'));
    exchangeRequests++;
    return Response.json(
      failExchange ? { error: 'invalid_grant' } : { id_token: idToken },
      {
        status: failExchange ? 400 : 200,
      },
    );
  },
});
const modules = new Map();

function synthetic(id, exports) {
  const m = new vm.SyntheticModule(
    Object.keys(exports),
    function () {
      for (const [k, v] of Object.entries(exports)) this.setExport(k, v);
    },
    { context, identifier: id },
  );
  modules.set(id, m);
}

synthetic('valibot', valibot);
synthetic('hono', hono);
synthetic('@scalar/hono-api-reference', scalar);
synthetic('next/headers', { headers: async () => incoming });
synthetic('cloudflare:workers', { env });
synthetic('jose', { ...jose, createRemoteJWKSet: () => localKeys });

async function load(file) {
  if (modules.has(file)) return modules.get(file);
  const pending = (async () => {
    const raw = file.endsWith('.sql?raw');
    if (raw || file.endsWith('.json')) {
      const contents = await readFile(raw ? file.slice(0, -4) : file, 'utf8');
      return new vm.SyntheticModule(
        ['default'],
        function () {
          this.setExport('default', raw ? contents : JSON.parse(contents));
        },
        { context, identifier: file },
      );
    }
    const code = ts.transpileModule(await readFile(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    return new vm.SourceTextModule(code, { context, identifier: file });
  })();
  modules.set(file, pending);
  return pending;
}

async function module(path) {
  if (path.endsWith('/handlers.ts')) return routeFacade(path, rawModule);
  return rawModule(path);
}

async function rawModule(path) {
  const m = await load(resolve(path));
  if (m.status === 'unlinked')
    await m.link(
      (spec, ref) =>
        modules.get(spec) ||
        load(
          resolve(
            dirname(ref.identifier),
            spec.endsWith('.json') || spec.endsWith('.sql?raw')
              ? spec
              : spec + '.ts',
          ),
        ),
    );
  if (m.status === 'linked') await m.evaluate();
  return m.namespace;
}

const { namedQueries } = await rawModule('app/sql/named-queries.ts');
const selectFixture = `-- name: sessions\n${countSessionsSql}`;
const readQuery = namedQueries(selectFixture);
assert.equal(readQuery('sessions'), countSessionsSql);
assert.throws(() => readQuery('missing'), /Missing SQL definition/);
assert.throws(
  () => namedQueries(`${selectFixture}\n${selectFixture}`),
  /duplicate SQL definition/,
);

const auth = await module('app/auth.ts'),
  start = await module('app/api/auth/google/handlers.ts'),
  callback = await module('app/api/auth/google/callback/handlers.ts'),
  logout = await module('app/api/auth/logout/handlers.ts');
const catches = await module('app/api/catches/handlers.ts'),
  entry = await module('app/api/catches/[id]/handlers.ts'),
  likes = await module('app/api/catches/[id]/like/handlers.ts'),
  profile = await module('app/api/profile/handlers.ts'),
  bootstrap = await module('app/api/bootstrap/handlers.ts'),
  publicProfile = await module('app/api/profiles/[userId]/handlers.ts');

// Exercise list authentication and privacy through the deployed Worker entry,
// including the Hono dispatch, rather than only calling individual handlers.
await rawModule('server/api.ts');
const workerModule = new vm.SourceTextModule(
  ts
    .transpileModule(await readFile('worker.ts', 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    })
    .outputText.replaceAll('import.meta.env.PROD', 'true'),
  { context },
);
await workerModule.link(async (specifier) => {
  if (specifier === './server/api') return load(resolve('server/api.ts'));
  assert.equal(specifier, 'vinext/server/fetch-handler');
  return new vm.SyntheticModule(
    ['default'],
    function () {
      this.setExport('default', {
        fetch() {
          throw Error(
            'List requests must use the authenticated direct handler.',
          );
        },
      });
    },
    { context },
  );
});
await workerModule.evaluate();
const listCatches = (request) =>
  workerModule.namespace.default.fetch(request, {}, {});

function request(
  path,
  method = 'GET',
  body,
  session = '',
  origin = env.APP_ORIGIN,
) {
  return new Request(env.APP_ORIGIN + path, {
    method,
    headers: {
      ...(method !== 'GET' ? { Origin: origin } : {}),
      Cookie: session,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

const params = (id) => ({
  params: Promise.resolve({ id: String(id), photoId: String(id), userId: id }),
});
const photoGet = await module('app/api/photos/[photoId]/handlers.ts'),
  photoPost = await module('app/api/catches/[id]/photos/handlers.ts'),
  photoDelete = await module(
    'app/api/catches/[id]/photos/[photoId]/handlers.ts',
  );
const valid = {
  date: '2026-09-27',
  location: '海岸',
  species: 'シロギス',
  count: 2,
};

async function sign(nonce, extra = {}) {
  return new jose.SignJWT({
    nonce,
    email_verified: true,
    family_name: '高山',
    given_name: '圭介',
    ...extra,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer('https://accounts.google.com')
    .setAudience(env.GOOGLE_CLIENT_ID)
    .setSubject(extra.sub || 'owner')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
}

async function begin() {
  const r = await start.GET(request('/api/auth/google'));
  assert.equal(r.status, 302);
  assert.match(
    r.headers.get('set-cookie'),
    /HttpOnly; SameSite=Lax; Max-Age=600; Secure/,
  );
  const u = new URL(r.headers.get('location'));
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  return {
    u,
    c: r.headers.get('set-cookie').split(';')[0],
    state: u.searchParams.get('state'),
    nonce: u.searchParams.get('nonce'),
  };
}

async function finish(flow, token) {
  idToken = token;
  return callback.GET(
    new Request(
      env.APP_ORIGIN +
        '/api/auth/google/callback?code=one-use&state=' +
        flow.state,
      {
        headers: { Cookie: flow.c },
      },
    ),
  );
}

async function login(sub = 'owner') {
  const f = await begin(),
    r = await finish(f, await sign(f.nonce, { sub }));
  assert.equal(r.headers.get('location'), env.APP_ORIGIN + '/');
  const c = r.headers
    .getSetCookie()
    .find((v) => v.startsWith('__Host-tsuri_session='));
  assert.ok(c);
  return c.split(';')[0];
}
// Spoofed Sites headers do not authenticate an independently hosted Worker.
incoming = new Headers({
  'oai-authenticated-user-id': 'owner',
  'oai-authenticated-user-email': 'owner@example.com',
});
assert.equal(await auth.getUser(), null);
for (const [mod, method, path] of [
  [catches, 'GET', '/api/catches'],
  [catches, 'POST', '/api/catches'],
  [entry, 'PUT', '/api/catches/1'],
  [entry, 'DELETE', '/api/catches/1'],
  [likes, 'PUT', '/api/catches/1/like'],
  [profile, 'GET', '/api/profile'],
  [bootstrap, 'GET', '/api/bootstrap'],
  [publicProfile, 'GET', '/api/profiles/owner'],
  [photoGet, 'GET', '/api/photos/1'],
  [photoPost, 'POST', '/api/catches/1/photos'],
  [photoDelete, 'DELETE', '/api/catches/1/photos/1'],
])
  assert.equal(
    (
      await mod[method](
        request(path, method, method === 'POST' ? valid : undefined),
        params('1'),
      )
    ).status,
    401,
  );
let f = await begin();
let r = await callback.GET(
  request('/api/auth/google/callback?state=' + f.state + '&code=x'),
);
assert.equal(exchangeRequests, 0);
assert.match(r.headers.get('location'), /login_error/);
r = await finish(f, await sign('wrong-nonce'));
assert.match(r.headers.get('location'), /login_error/);
assert.equal(sql.prepare(countSessionsSql).get().n, 0);
await finish(f, await sign(f.nonce));
assert.equal(exchangeRequests, 1, 'State is single use');
f = await begin();
sql.prepare(expireOauthTransactionsSql).run();
r = await finish(f, await sign(f.nonce));
assert.match(r.headers.get('location'), /login_error/);
assert.equal(exchangeRequests, 1);
for (const extra of [{ email_verified: false }]) {
  f = await begin();
  r = await finish(f, await sign(f.nonce, extra));
  assert.match(r.headers.get('location'), /login_error/);
}
for (const token of [
  await new jose.SignJWT({ nonce: 'n', email_verified: true })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer('https://evil.example')
    .setAudience('test-client')
    .setSubject('owner')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey),
  await new jose.SignJWT({ nonce: 'n', email_verified: true })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer('https://accounts.google.com')
    .setAudience('wrong-client')
    .setSubject('owner')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey),
])
  await assert.rejects(auth.verifyGoogleIdToken(token, 'n'));
f = await begin();
failExchange = true;
r = await finish(f, '');
failExchange = false;
assert.match(r.headers.get('location'), /login_error/);
const owner = await login(),
  other = await login('other');
env.DEMO_OWNER_ID = 'google:owner';
env.GOOGLE_MAPS_API_KEY = 'public-browser-maps-key';
for (const [session, userId, canManageDemo] of [
  [owner, 'google:owner', true],
  [other, 'google:other', false],
]) {
  const response = await bootstrap.GET(
    request('/api/bootstrap', 'GET', undefined, session),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(response.headers.get('Vary'), 'Cookie, Authorization');
  assert.deepEqual(await response.json(), {
    userId,
    initialName: '高山 圭介',
    mapsApiKey: 'public-browser-maps-key',
    canManageDemo,
  });
}
delete env.DEMO_OWNER_ID;
delete env.GOOGLE_MAPS_API_KEY;
assert.equal(
  sql.prepare(readProfileDisplayNameSql).get('google:owner').display_name,
  '高山 圭介',
);
assert.ok(
  !sql.prepare(findSessionByHashSql).get(owner.split('=')[1]),
  'Only hash is persisted',
);
const expired = await new jose.SignJWT({ nonce: 'n', email_verified: true })
  .setProtectedHeader({ alg: 'RS256', kid: 'test' })
  .setIssuer('https://accounts.google.com')
  .setAudience('test-client')
  .setSubject('owner')
  .setIssuedAt(1)
  .setExpirationTime(2)
  .sign(privateKey);
await assert.rejects(auth.verifyGoogleIdToken(expired, 'n'));
const forgedParts = (await sign('n')).split('.');
forgedParts[2] =
  (forgedParts[2][0] === 'A' ? 'B' : 'A') + forgedParts[2].slice(1);
await assert.rejects(auth.verifyGoogleIdToken(forgedParts.join('.'), 'n'));
// Invalid direct POST/PUT requests must leave stored catches, fish and photos unchanged.
const badInputs = [
  { ...valid, date: '2026-02-30' },
  { ...valid, date: '2026-9-01' },
  { ...valid, date: '' },
  { ...valid, location: '   ' },
  { ...valid, location: '海'.repeat(121) },
  { ...valid, species: ' ' },
  { ...valid, species: '魚'.repeat(81) },
  ...['', null, 0, -1, 1.5, 10000, 'abc'].map((count) => ({ ...valid, count })),
  ...[-1, 1000, 'abc', 'Infinity'].map((length) => ({ ...valid, length })),
  { ...valid, memo: '海'.repeat(2001) },
  { ...valid, fish: [] },
  {
    ...valid,
    fish: Array.from({ length: 21 }, (_, i) => ({
      species: String(i),
      count: 1,
    })),
  },
  {
    ...valid,
    fish: [
      { species: 'アジ', count: 1 },
      { species: ' アジ ', count: 2 },
    ],
  },
];
for (const input of badInputs) {
  const before = sql.prepare(countCatchesSql).get().n;
  assert.equal(
    (await catches.POST(request('/api/catches', 'POST', input, owner))).status,
    400,
  );
  assert.equal(sql.prepare(countCatchesSql).get().n, before);
}
const record = await catches.POST(
  request('/api/catches', 'POST', valid, owner),
);
assert.equal(record.status, 201);
const { id } = await record.json();
for (const input of badInputs) {
  const before = JSON.stringify({
    catches: sql.prepare(listCatchesSql).all(),
    fish: sql.prepare(listCatchFishSql).all(),
  });
  assert.equal(
    (
      await entry.PUT(
        request('/api/catches/' + id, 'PUT', input, owner),
        params(id),
      )
    ).status,
    400,
  );
  assert.equal(
    JSON.stringify({
      catches: sql.prepare(listCatchesSql).all(),
      fish: sql.prepare(listCatchFishSql).all(),
    }),
    before,
  );
}
assert.equal(
  (
    await entry.PUT(
      request(
        '/api/catches/' + id,
        'PUT',
        { ...valid, count: '3', length: 0, location: ' 海岸 ' },
        owner,
      ),
      params(id),
    )
  ).status,
  200,
);
assert.equal(sql.prepare(findCatchLengthSql).get(id).length, 0);
assert.equal(
  (
    await photoPost.POST(
      request(`/api/catches/${id}/photos`, 'POST', undefined, other),
      params(id),
    )
  ).status,
  403,
);
const form = new FormData();
form.append(
  'photo',
  new File([new Uint8Array([255, 216, 255, 224])], 'test.jpg', {
    type: 'image/jpeg',
  }),
);
form.append('species', 'シロギス');
form.append('featured', 'true');
const uploaded = await photoPost.POST(
  new Request(env.APP_ORIGIN + `/api/catches/${id}/photos`, {
    method: 'POST',
    headers: { Origin: env.APP_ORIGIN, Cookie: owner },
    body: form,
  }),
  params(id),
);
assert.equal(uploaded.status, 201);
const photoId = (await uploaded.json()).id;
assert.equal(
  sql.prepare(findFeaturedPhotoIdSql).get(id).featured_photo_id,
  photoId,
);
const image = await photoGet.GET(
  request('/api/photos/' + photoId, 'GET', undefined, other),
  params(photoId),
);
assert.equal(image.status, 200);
assert.match(image.headers.get('cache-control'), /private, no-store/);
assert.equal(
  (await photoGet.GET(request('/api/photos/' + photoId), params(photoId)))
    .status,
  401,
);
// The removed guest query cannot bypass authentication, and its DB column is gone.
assert.ok(
  !sql
    .prepare(listCatchColumnsSql)
    .all()
    .some((column) => column.name === 'guest_public'),
);
for (const path of ['/api/catches', '/api/catches?guest=1'])
  assert.equal((await listCatches(request(path))).status, 401);
assert.equal(
  (
    await photoGet.GET(
      request('/api/photos/' + photoId + '?guest=1'),
      params(photoId),
    )
  ).status,
  401,
);
const restoredRows = await (
  await listCatches(request('/api/catches', 'GET', undefined, owner))
).json();
assert.ok(restoredRows.some((row) => row.id === id));
assert.ok(
  restoredRows.every(
    (row) => !('guest_public' in row) && !('guestPublic' in row),
  ),
);
assert.equal(
  typeof entry.GET,
  'undefined',
  'The guest detail endpoint has been removed',
);

assert.equal(
  (
    await photoDelete.DELETE(
      request(
        `/api/catches/${id}/photos/${photoId}`,
        'DELETE',
        undefined,
        other,
      ),
      { params: Promise.resolve({ id: String(id), photoId: String(photoId) }) },
    )
  ).status,
  403,
);
const multi = {
  date: '2026-09-28',
  location: '港',
  fish: [
    { species: 'アジ', count: 3, length: 18 },
    { species: 'サバ', count: 2, length: 24 },
  ],
  method: 'サビキ',
  memo: '',
};
const multiCreated = await catches.POST(
  request('/api/catches', 'POST', multi, owner),
);
assert.equal(multiCreated.status, 201);
const multiId = (await multiCreated.json()).id;
const listed = await (
    await listCatches(request('/api/catches', 'GET', undefined, owner))
  ).json(),
  multiRow = listed.find((x) => x.id === multiId);
assert.deepEqual(
  multiRow.fish.map((x) => [x.species, x.count]),
  [
    ['アジ', 3],
    ['サバ', 2],
  ],
);

async function uploadFishPhoto(species, featured = false) {
  const data = new FormData();
  data.append(
    'photo',
    new File([new Uint8Array([255, 216, 255, 224])], species + '.jpg', {
      type: 'image/jpeg',
    }),
  );
  data.append('species', species);
  data.append('featured', String(featured));
  return photoPost.POST(
    new Request(env.APP_ORIGIN + `/api/catches/${multiId}/photos`, {
      method: 'POST',
      headers: { Origin: env.APP_ORIGIN, Cookie: owner },
      body: data,
    }),
    params(multiId),
  );
}

const ajiPhoto = await (await uploadFishPhoto('アジ')).json(),
  sabaPhoto = await (await uploadFishPhoto('サバ', true)).json();
assert.equal(
  sql.prepare(findFeaturedPhotoIdSql).get(multiId).featured_photo_id,
  sabaPhoto.id,
);
const changed = {
  ...multi,
  photoAssignments: [
    { photoId: ajiPhoto.id, species: 'サバ' },
    { photoId: sabaPhoto.id, species: 'アジ' },
  ],
  featuredPhotoId: ajiPhoto.id,
};
assert.equal(
  (
    await entry.PUT(
      request('/api/catches/' + multiId, 'PUT', changed, owner),
      params(multiId),
    )
  ).status,
  200,
);
assert.equal(
  sql.prepare(findFeaturedPhotoIdSql).get(multiId).featured_photo_id,
  ajiPhoto.id,
);
assert.equal(sql.prepare(findPhotoSpeciesSql).get(ajiPhoto.id).species, 'サバ');
for (const method of ['PUT', 'DELETE'])
  assert.equal(
    (
      await entry[method](
        request(
          '/api/catches/' + id,
          method,
          method === 'PUT' ? valid : undefined,
          other,
        ),
        params(id),
      )
    ).status,
    403,
  );
assert.equal(
  (
    await catches.POST(
      request('/api/catches', 'POST', valid, owner, 'https://evil.example'),
    )
  ).status,
  403,
);
for (let i = 0; i < 2; i++)
  assert.equal(
    (
      await likes.PUT(
        request(`/api/catches/${id}/like`, 'PUT', undefined, other),
        params(id),
      )
    ).status,
    200,
  );
assert.equal(sql.prepare(countLikesSql).get().n, 1);
for (let i = 0; i < 2; i++)
  await likes.DELETE(
    request(`/api/catches/${id}/like`, 'DELETE', undefined, other),
    params(id),
  );
assert.equal(sql.prepare(countLikesSql).get().n, 0);
await profile.PUT(
  request('/api/profile', 'PUT', { displayName: '釣り好き', bio: '海' }, owner),
);
await login();
assert.equal(
  sql.prepare(readProfileDisplayNameSql).get('google:owner').display_name,
  '釣り好き',
);
const publicData = await (
  await publicProfile.GET(
    request('/api/profiles/google:owner', 'GET', undefined, other),
    params('google:owner'),
  )
).json();
assert.ok(!('email' in publicData));
// Map privacy and immutable trip snapshots are exercised against real SQLite migrations.
const spotsApi = await module('app/api/spots/handlers.ts'),
  spotApi = await module('app/api/spots/[id]/handlers.ts');
assert.equal((await spotsApi.GET(request('/api/spots'))).status, 401);
const point = { latitude: 35.123, longitude: 139.456, source: 'gps' };
const mapped = await catches.POST(
  request('/api/catches', 'POST', { ...multi, position: point }, owner),
);
assert.equal(mapped.status, 201);
const mappedId = (await mapped.json()).id;
const ownerRows = await (
  await listCatches(request('/api/catches', 'GET', undefined, owner))
).json();
const savedPosition = ownerRows.find((x) => x.id === mappedId).position,
  spotId = savedPosition.spotId;
assert.equal(savedPosition.latitude, point.latitude);
const otherRows = await (
  await listCatches(request('/api/catches', 'GET', undefined, other))
).json();
assert.equal(otherRows.find((x) => x.id === mappedId).position, null);
assert.equal(
  (
    await (
      await spotsApi.GET(request('/api/spots', 'GET', undefined, other))
    ).json()
  ).length,
  0,
);
const savedSpot = (
  await (
    await spotsApi.GET(request('/api/spots', 'GET', undefined, owner))
  ).json()
).find((s) => s.id === spotId);
assert.equal(
  (
    await spotApi.PUT(
      request(
        '/api/spots/' + spotId,
        'PUT',
        { ...savedSpot, name: '移動後', latitude: 36, favorite: true },
        other,
      ),
      params(spotId),
    )
  ).status,
  404,
);
assert.equal(
  (
    await spotApi.PUT(
      request(
        '/api/spots/' + spotId,
        'PUT',
        { ...savedSpot, favorite: true },
        owner,
        'https://evil.example',
      ),
      params(spotId),
    )
  ).status,
  403,
);
assert.equal(
  (
    await spotApi.PUT(
      request(
        '/api/spots/' + spotId,
        'PUT',
        { ...savedSpot, name: '移動後', latitude: 36, favorite: true },
        owner,
      ),
      params(spotId),
    )
  ).status,
  200,
);
assert.equal(
  sql.prepare(findCatchLatitudeSql).get(mappedId).latitude,
  point.latitude,
);
assert.equal(
  sql.prepare(findCatchLocationLabelSql).get(mappedId).location,
  multi.location,
);
const reused = await catches.POST(
  request(
    '/api/catches',
    'POST',
    {
      ...multi,
      location: '移動後',
      position: { ...point, latitude: 36, spotId, source: 'saved' },
    },
    owner,
  ),
);
assert.equal(reused.status, 201);
assert.equal(sql.prepare(countSpotsSql).get().n, 1);
for (const bad of [
  { ...point, latitude: 91 },
  { ...point, longitude: -181 },
  { ...point, latitude: '35' },
  { ...point, latitude: null },
  { ...point, source: 'bad' },
  { ...point, spotId: 0 },
  {},
])
  assert.equal(
    (
      await catches.POST(
        request('/api/catches', 'POST', { ...multi, position: bad }, owner),
      )
    ).status,
    400,
  );
assert.equal(
  (
    await catches.POST(
      request(
        '/api/catches',
        'POST',
        { ...multi, position: { ...point, spotId } },
        other,
      ),
    )
  ).status,
  403,
);
assert.equal(
  (
    await entry.PUT(
      request(
        '/api/catches/' + mappedId,
        'PUT',
        { ...multi, photoAssignments: [], featuredPhotoId: null },
        owner,
      ),
      params(mappedId),
    )
  ).status,
  200,
);
assert.equal(
  sql.prepare(findCatchLatitudeSql).get(mappedId).latitude,
  point.latitude,
  'Older client edits preserve positions',
);
assert.equal(
  (
    await entry.PUT(
      request(
        '/api/catches/' + mappedId,
        'PUT',
        {
          ...multi,
          position: null,
          photoAssignments: [],
          featuredPhotoId: null,
        },
        owner,
      ),
      params(mappedId),
    )
  ).status,
  200,
);
assert.equal(sql.prepare(findCatchPositionSql).get(mappedId), undefined);
// Issue #31: check real API responses for every viewer/visibility combination.
const privacyRows = async (session) =>
  await (
    await listCatches(request('/api/catches', 'GET', undefined, session))
  ).json();
const privacyCreate = await catches.POST(
  request('/api/catches', 'POST', { ...multi, position: point }, owner),
);
assert.equal(privacyCreate.status, 201);
const privacyId = (await privacyCreate.json()).id;
const privacyRow = async (session) =>
  (await privacyRows(session)).find((x) => x.id === privacyId);
assert.equal(
  (await privacyRow(owner)).locationVisibility,
  'area',
  'Default is approximate area',
);
const initialArea = (await privacyRow(other)).publicArea;
assert.deepEqual(JSON.parse(JSON.stringify(initialArea)), {
  latitude: 35.15,
  longitude: 139.45,
  radius: 8000,
});
assert.equal((await privacyRow(other)).position, null);
assert.ok(
  !JSON.stringify(await privacyRow(other)).includes('35.123'),
  'No exact latitude anywhere in the response',
);
assert.ok(
  !JSON.stringify(await privacyRow(other)).includes('139.456'),
  'No exact longitude anywhere in the response',
);
assert.ok(
  !Object.hasOwn(await privacyRow(other), 'public_latitude'),
  'Internal columns are not sent',
);
assert.deepEqual(
  JSON.parse(JSON.stringify((await privacyRow(other)).publicArea)),
  JSON.parse(JSON.stringify(initialArea)),
  'Repeated visits return the same coarse center',
);
for (const visibility of ['area', 'exact', 'private']) {
  const update = {
    ...multi,
    locationVisibility: visibility,
    photoAssignments: [],
    featuredPhotoId: null,
  };
  assert.equal(
    (
      await entry.PUT(
        request('/api/catches/' + privacyId, 'PUT', update, owner),
        params(privacyId),
      )
    ).status,
    200,
  );
  const self = await privacyRow(owner),
    guest = await privacyRow(other);
  assert.equal(self.position.latitude, point.latitude);
  assert.equal(self.location, multi.location);
  assert.equal(guest.locationVisibility, visibility);
  if (visibility === 'exact') {
    assert.equal(guest.position.latitude, point.latitude);
    assert.equal(guest.position.longitude, point.longitude);
    assert.ok(
      !Object.hasOwn(guest.position, 'spotId'),
      'Private saved spot IDs never leak',
    );
    assert.equal(guest.publicArea, null);
    assert.equal(guest.locationHidden, false);
  } else {
    assert.equal(guest.position, null);
    assert.ok(!JSON.stringify(guest).includes('35.123'));
    assert.ok(!JSON.stringify(guest).includes('139.456'));
    if (visibility === 'private') {
      assert.equal(guest.location, '');
      assert.equal(guest.locationHidden, true);
      assert.equal(guest.publicArea, null);
    } else {
      assert.equal(guest.location, multi.location);
      assert.ok(guest.publicArea);
      assert.equal(guest.locationHidden, false);
    }
  }
}
// Older clients preserve private visibility, including when replacing a position.
assert.equal(
  (
    await entry.PUT(
      request(
        '/api/catches/' + privacyId,
        'PUT',
        {
          ...multi,
          position: { ...point, latitude: 36.123 },
          photoAssignments: [],
          featuredPhotoId: null,
        },
        owner,
      ),
      params(privacyId),
    )
  ).status,
  200,
);
assert.equal((await privacyRow(other)).locationHidden, true);
assert.equal((await privacyRow(owner)).position.latitude, 36.123);
for (const invalid of ['', null, 'public', 1, {}, []]) {
  const before = JSON.stringify(sql.prepare(findCatchSql).get(privacyId));
  assert.equal(
    (
      await catches.POST(
        request(
          '/api/catches',
          'POST',
          { ...multi, locationVisibility: invalid },
          owner,
        ),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await entry.PUT(
        request(
          '/api/catches/' + privacyId,
          'PUT',
          { ...multi, locationVisibility: invalid },
          owner,
        ),
        params(privacyId),
      )
    ).status,
    400,
  );
  assert.equal(
    JSON.stringify(sql.prepare(findCatchSql).get(privacyId)),
    before,
  );
}
assert.equal(
  (
    await entry.PUT(
      request(
        '/api/catches/' + privacyId,
        'PUT',
        { ...multi, locationVisibility: 'exact' },
        other,
      ),
      params(privacyId),
    )
  ).status,
  403,
);
// A legacy snapshot has no published area until the owner explicitly saves it.
sql.prepare(clearPublicCoordinatesSql).run(privacyId);
assert.equal((await privacyRow(other)).position, null);
assert.equal((await privacyRow(other)).publicArea, null);
assert.equal((await privacyRow(other)).location, multi.location);
assert.equal(
  (
    await entry.PUT(
      request(
        '/api/catches/' + privacyId,
        'PUT',
        { ...multi, photoAssignments: [], featuredPhotoId: null },
        owner,
      ),
      params(privacyId),
    )
  ).status,
  200,
);
assert.equal(
  (await privacyRow(other)).publicArea,
  null,
  'Older edits do not publish legacy coordinates',
);
assert.equal(
  (
    await entry.PUT(
      request(
        '/api/catches/' + privacyId,
        'PUT',
        {
          ...multi,
          locationVisibility: 'area',
          position: null,
          photoAssignments: [],
          featuredPhotoId: null,
        },
        owner,
      ),
      params(privacyId),
    )
  ).status,
  200,
);
assert.equal((await privacyRow(other)).publicArea, null);
assert.equal((await privacyRow(owner)).position, null);
const { approximateArea } = await module('app/location-privacy.ts');
for (const latitude of [
  -90, -89.999, -35.123, 0, 35.099999999999, 35.1, 89.999, 90,
])
  for (const longitude of [
    -180, -179.999, -139.456, 0, 139.499999999, 179.999, 180,
  ]) {
    const area = approximateArea({ latitude, longitude, source: 'map' });
    assert.ok(Math.abs(area.latitude) <= 90 && Math.abs(area.longitude) <= 180);
    const rad = Math.PI / 180,
      dlat = (latitude - area.latitude) * rad,
      dlon = (longitude - area.longitude) * rad;
    const a =
      Math.sin(dlat / 2) ** 2 +
      Math.cos(latitude * rad) *
        Math.cos(area.latitude * rad) *
        Math.sin(dlon / 2) ** 2;
    assert.ok(
      6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) <= area.radius,
      'The circle contains every point in its cell',
    );
  }
console.log(
  'Location privacy passed: three scopes, both identities, defaults, stable coarse areas, boundary coverage, raw-response secrecy, invalid input and legacy compatibility.',
);
const reusedId = (await reused.json()).id;
assert.equal(
  (
    await entry.DELETE(
      request('/api/catches/' + reusedId, 'DELETE', undefined, owner),
      params(reusedId),
    )
  ).status,
  200,
);
assert.equal(sql.prepare(findCatchPositionSql).get(reusedId), undefined);
console.log(
  'Fishing map API passed: private coordinates/spots, CSRF, ownership, coordinate validation, reuse, favorites, immutable snapshots, legacy edits, clear and delete.',
);
// Issue #7: real routes, SQLite migrations, two authenticated identities.
const gearApi = await module('app/api/gear/handlers.ts'),
  gearEditApi = await module('app/api/gear/[id]/handlers.ts'),
  setsApi = await module('app/api/gear-sets/handlers.ts'),
  setEditApi = await module('app/api/gear-sets/[id]/handlers.ts'),
  historyApi = await module('app/api/gear-history/handlers.ts');
const send = (api, method, path, value, identity = owner, id = 1) =>
  api[method](request(path, method, value, identity), params(id));
for (const api of [gearApi, setsApi, historyApi]) {
  assert.equal((await api.GET(request('/api/gear'))).status, 401);
}
const gearValue = {
  kind: 'ロッド',
  name: '記録時のロッド',
  spec: 'PE 0.8号',
  memo: 'PRIVATE-GEAR-MEMO',
  favorite: true,
};
for (const value of [
  { ...gearValue, name: '' },
  { ...gearValue, kind: '不明' },
  { ...gearValue, spec: 'x'.repeat(301) },
  { ...gearValue, favorite: 'true' },
])
  assert.equal((await send(gearApi, 'POST', '/api/gear', value)).status, 400);
assert.equal(
  (
    await gearApi.POST(
      request('/api/gear', 'POST', gearValue, owner, 'https://evil.example'),
    )
  ).status,
  403,
);
const gearResponse = await send(gearApi, 'POST', '/api/gear', gearValue);
assert.equal(gearResponse.status, 201);
const ownedGear = await gearResponse.json();
const setValue = {
  name: '堤防用',
  gear: [ownedGear],
  method: 'テンヤ',
  favorite: true,
};
const setResponse = await send(setsApi, 'POST', '/api/gear-sets', setValue);
assert.equal(setResponse.status, 201);
const ownedSet = await setResponse.json();
assert.equal(
  (
    await send(setsApi, 'POST', '/api/gear-sets', {
      name: 'ロッドだけ',
      gear: [ownedGear],
    })
  ).status,
  201,
);
assert.equal(
  (await send(setsApi, 'POST', '/api/gear-sets', { name: '未登録', gear: [] }))
    .status,
  201,
);
assert.equal(
  (await send(setsApi, 'POST', '/api/gear-sets', setValue, other)).status,
  403,
);
assert.equal(
  (
    await send(
      gearEditApi,
      'PUT',
      '/api/gear/' + ownedGear.id,
      gearValue,
      other,
      ownedGear.id,
    )
  ).status,
  404,
);
assert.equal(
  (
    await send(
      setEditApi,
      'PUT',
      '/api/gear-sets/' + ownedSet.id,
      setValue,
      other,
      ownedSet.id,
    )
  ).status,
  404,
);
assert.equal(
  (
    await (
      await gearApi.GET(request('/api/gear', 'GET', undefined, other))
    ).json()
  ).some((g) => g.id === ownedGear.id),
  false,
);
assert.equal(
  (
    await (
      await setsApi.GET(request('/api/gear-sets', 'GET', undefined, other))
    ).json()
  ).some((g) => g.id === ownedSet.id),
  false,
);
const combo = {
  setId: ownedSet.id,
  setName: ownedSet.name,
  method: 'テンヤ',
  gear: [ownedGear],
  species: ['タチウオ'],
};
const temp = {
  id: null,
  kind: '仕掛け',
  name: '借りた仕掛け',
  manufacturer: '',
  model: '',
  spec: '20g',
  memo: 'NEVER-PUBLISH',
};
const recordPayload = {
  date: '2026-10-19',
  location: '港',
  fish: [{ species: 'タチウオ', count: 5, length: 90 }],
  memo: 'gear-test',
  combinations: [
    combo,
    { ...combo, method: '浮き釣り', gear: [ownedGear, temp] },
  ],
};
assert.equal(
  (await send(catches, 'POST', '/api/catches', recordPayload, other)).status,
  403,
);
assert.equal(
  (
    await send(catches, 'POST', '/api/catches', {
      ...recordPayload,
      combinations: [
        { ...combo, setId: null, gear: [temp], species: ['アジ'] },
      ],
    })
  ).status,
  400,
);
const catchResponse = await send(
  catches,
  'POST',
  '/api/catches',
  recordPayload,
);
assert.equal(catchResponse.status, 201);
const gearCatchId = (await catchResponse.json()).id;
const getGearRecord = async (identity = owner) =>
  (
    await (
      await listCatches(request('/api/catches', 'GET', undefined, identity))
    ).json()
  ).find((c) => c.id === gearCatchId);
const originalGearRecord = await getGearRecord();
assert.equal(originalGearRecord.combinations.length, 2);
assert.equal(
  JSON.stringify(originalGearRecord).includes('PRIVATE-GEAR-MEMO'),
  false,
);
assert.equal(
  JSON.stringify(originalGearRecord).includes('NEVER-PUBLISH'),
  false,
);
assert.deepEqual(
  (await getGearRecord(other)).combinations,
  originalGearRecord.combinations,
);
assert.equal(
  (
    await send(
      gearEditApi,
      'PUT',
      '/api/gear/' + ownedGear.id,
      { ...ownedGear, name: '変更済み', spec: 'PE 2号', retired: true },
      owner,
      ownedGear.id,
    )
  ).status,
  200,
);
assert.equal(
  (
    await send(
      setEditApi,
      'PUT',
      '/api/gear-sets/' + ownedSet.id,
      { ...ownedSet, name: '変更済みセット', retired: true },
      owner,
      ownedSet.id,
    )
  ).status,
  200,
);
assert.deepEqual(
  (await getGearRecord()).combinations,
  originalGearRecord.combinations,
);
const history = async (query = '', identity = owner) =>
  (
    await historyApi.GET(
      request('/api/gear-history' + query, 'GET', undefined, identity),
    )
  ).json();
assert.equal((await history('?gearId=' + ownedGear.id)).items.length, 2);
assert.equal(
  (
    await history(
      '?setId=' + ownedSet.id + '&species=' + encodeURIComponent('タチウオ'),
    )
  ).items.length,
  2,
);
assert.equal(
  (await history('?species=' + encodeURIComponent('アジ'))).items.length,
  0,
);
assert.equal((await history('?gearId=' + ownedGear.id, other)).items.length, 0);
const previous = (await history('?gearId=' + ownedGear.id)).items;
const exact = await history('?combinationId=' + previous[0].id);
assert.equal(exact.items.length, 1);
assert.equal(
  'count' in exact.items[0],
  false,
  'history must not attribute catch totals to a combination',
);
const copied = await send(catches, 'POST', '/api/catches', {
  ...recordPayload,
  combinations: [{ ...previous[0], method: '別の釣り方' }],
});
assert.equal(copied.status, 201, 'retired gear and removed sets can be reused');
assert.deepEqual(
  (await getGearRecord()).combinations,
  originalGearRecord.combinations,
);
assert.equal(
  (
    await send(setsApi, 'POST', '/api/gear-sets', {
      name: '履歴から保存',
      gear: previous[1].gear,
      method: previous[1].method,
    })
  ).status,
  201,
);
const updatePayload = {
  ...recordPayload,
  fish: [{ species: 'アジ', count: 1 }],
  photoAssignments: [],
  featuredPhotoId: null,
};
delete updatePayload.combinations;
assert.equal(
  (
    await send(
      entry,
      'PUT',
      '/api/catches/' + gearCatchId,
      updatePayload,
      owner,
      gearCatchId,
    )
  ).status,
  200,
);
const afterLegacyEdit = await getGearRecord();
assert.deepEqual(
  afterLegacyEdit.combinations[0].gear,
  originalGearRecord.combinations[0].gear,
);
assert.equal(
  afterLegacyEdit.combinations[0].species.length,
  0,
  'removed fish cannot leave stale associations',
);
assert.equal(
  (
    await send(
      entry,
      'DELETE',
      '/api/catches/' + gearCatchId,
      undefined,
      owner,
      gearCatchId,
    )
  ).status,
  200,
);
assert.equal(sql.prepare(countCatchCombinationsSql).get(gearCatchId).n, 0);
for (const combinations of [
  Array.from({ length: 21 }, () => combo),
  [{ ...combo, gear: [ownedGear, ownedGear] }],
  [
    {
      ...combo,
      gear: Array.from({ length: 31 }, (_, i) => ({
        ...temp,
        name: 'temp' + i,
      })),
    },
  ],
]) {
  assert.equal(
    (
      await send(catches, 'POST', '/api/catches', {
        ...recordPayload,
        combinations,
      })
    ).status,
    400,
  );
}
const maxPayload = {
  ...recordPayload,
  fish: Array.from({ length: 20 }, (_, i) => ({ species: '魚' + i, count: 1 })),
  combinations: Array.from({ length: 20 }, (_, i) => ({
    ...combo,
    species: ['魚' + i],
    gear: Array.from({ length: 30 }, (_, j) => ({ ...temp, name: '道具' + j })),
  })),
};
const maxResponse = await send(catches, 'POST', '/api/catches', maxPayload);
assert.equal(
  maxResponse.status,
  201,
  'maximum fish/combination/gear counts can be stored together',
);
const maxId = (await maxResponse.json()).id;
assert.equal(sql.prepare(countCatchCombinationsSql).get(maxId).n, 20);
assert.equal(sql.prepare(countCatchFishSql).get(maxId).n, 20);
assert.equal(
  (
    await send(
      entry,
      'PUT',
      '/api/catches/' + maxId,
      { ...maxPayload, photoAssignments: [], featuredPhotoId: null },
      owner,
      maxId,
    )
  ).status,
  200,
);
const storageApi = await module('app/api/profile/storage/handlers.ts');
const groupedIds = [];
for (const index of [0, 1]) {
  const response = await send(catches, 'POST', '/api/catches', {
    ...valid,
    location: `grouped-${index}`,
    fish: [
      { species: 'アジ', count: index + 1 },
      { species: 'サバ', count: index + 3 },
    ],
    combinations: [
      {
        method: `釣り方${index}`,
        species: ['アジ'],
        gear: [{ ...temp, name: `仕掛け${index}` }],
      },
    ],
    position: {
      latitude: 35.11 + index * 0.2,
      longitude: 139.45,
      source: 'map',
    },
    locationVisibility: index === 0 ? 'private' : 'exact',
  });
  assert.equal(response.status, 201);
  groupedIds.push((await response.json()).id);
}
for (const identity of [owner, other]) {
  const rows = await (
    await listCatches(request('/api/catches', 'GET', undefined, identity))
  ).json();
  for (const [index, id] of groupedIds.entries()) {
    const row = rows.find((row) => row.id === id);
    assert.deepEqual(
      row.fish.map(({ species, count }) => ({ species, count })),
      [
        { species: 'アジ', count: index + 1 },
        { species: 'サバ', count: index + 3 },
      ],
      'Indexing keeps fish associated with their catch and in display order',
    );
    assert.equal(row.combinations.length, 1);
    assert.equal(row.combinations[0].method, `釣り方${index}`);
    if (identity === other && index === 0) {
      assert.equal(row.position, null);
      assert.equal(row.locationHidden, true);
    } else {
      assert.equal(row.position.latitude, 35.11 + index * 0.2);
      if (identity === other) assert.equal('spotId' in row.position, false);
    }
  }
}
assert.equal(
  (await storageApi.GET(request('/api/profile/storage'))).status,
  401,
);
assert.equal(
  (
    await storageApi.GET(
      request('/api/profile/storage', 'GET', undefined, owner),
    )
  ).status,
  200,
);
console.log(
  'Gear API passed: validation, ownership, CSRF, shared snapshots without private memos, retired reuse, independent sets and copies, history filters and cascade cleanup.',
);
assert.equal(
  (
    await logout.POST(
      request(
        '/api/auth/logout',
        'POST',
        undefined,
        owner,
        'https://evil.example',
      ),
    )
  ).status,
  403,
);
// OpenAPI documentation uses the deployed Hono router and the existing session.
const { api: honoApi } = await rawModule('server/api.ts');
const { operations } = await rawModule('lib/api/generated/operations.gen.ts');
const declared = operations.map((op) => `${op.method} ${op.path}`).sort();
const routed = honoApi.routes
  .filter(
    (r) =>
      !['ALL', 'OPTIONS'].includes(r.method) &&
      !['/api/docs', '/api/openapi.json'].includes(r.path),
  )
  .map((r) => `${r.method} ${r.path}`)
  .sort();
assert.deepEqual(Array.from(routed), Array.from(declared));
for (const stage of ['local', 'staging', 'production', undefined]) {
  env.APP_ENV = stage;
  for (const path of ['/api/docs', '/api/openapi.json']) {
    const enabled = stage === 'local' || stage === 'staging';
    assert.equal(
      (await honoApi.fetch(request(path))).status,
      enabled ? 401 : 404,
    );
    const response = await honoApi.fetch(
      request(path, 'GET', undefined, owner),
    );
    assert.equal(response.status, enabled ? 200 : 404);
    if (enabled && path.endsWith('.json')) {
      const document = await response.json();
      assert.equal(document.openapi, '3.1.0');
      assert.equal(
        Object.values(document.paths).flatMap(Object.values).length,
        30,
      );
    } else if (enabled) {
      assert.match(response.headers.get('content-type'), /text\/html/);
      assert.match(await response.text(), /\/api\/openapi.json/);
    }
  }
}
assert.equal(
  (
    await honoApi.fetch(
      request('/api/no-such-operation', 'GET', undefined, owner),
    )
  ).status,
  404,
);
assert.equal(
  (await honoApi.fetch(request('/api/catches', 'PATCH', undefined, owner)))
    .status,
  405,
);
assert.equal(
  (await honoApi.fetch(request('/api/catches', 'OPTIONS'))).status,
  204,
);
console.log(
  'OpenAPI management passed: complete routes, authenticated docs, local/staging visibility and production 404.',
);
assert.equal(
  (await logout.POST(request('/api/auth/logout', 'POST', undefined, owner)))
    .status,
  204,
);
assert.equal(
  (await listCatches(request('/api/catches', 'GET', undefined, owner))).status,
  401,
);
sql.prepare(expireSessionsSql).run();
assert.equal(
  (await listCatches(request('/api/catches', 'GET', undefined, other))).status,
  401,
);
console.log(
  'Cloudflare auth checks passed: JWT verification, state/nonce/PKCE, replay, expiry, header spoofing, sessions, logout, CSRF, two identities, ownership, profile preservation and idempotent likes.',
);
