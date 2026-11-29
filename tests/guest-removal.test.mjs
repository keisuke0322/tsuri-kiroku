import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { readFile, readdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  beforeDeployment,
  afterDeployment,
  cleanupMigration,
  cleanupMigrations,
} from '../scripts/cloudflare-migrations.mjs';
import { readSql, renderSql } from '../scripts/read-sql.mjs';

const enableForeignKeysSql = readSql(
  new URL('./sql/common/enable-foreign-keys.sql', import.meta.url),
);
const seedGuestEraDataSql = readSql(
  new URL('./sql/guest-removal/seed-guest-era-data.sql', import.meta.url),
);
const listSchemaObjectsSql = readSql(
  new URL('./sql/guest-removal/list-schema-objects.sql', import.meta.url),
);
const dumpTableSql = readSql(
  new URL('./sql/common/dump-table.sql', import.meta.url),
);
const listCatchColumnsSql = readSql(
  new URL('./sql/common/list-catch-columns.sql', import.meta.url),
);
const markPublicCatchSql = readSql(
  new URL('./sql/guest-removal/mark-public-catch.sql', import.meta.url),
);
const listGuestFlagsSql = readSql(
  new URL('./sql/guest-removal/list-guest-flags.sql', import.meta.url),
);
const foreignKeyCheckSql = readSql(
  new URL('./sql/common/foreign-key-check.sql', import.meta.url),
);
const integrityCheckSql = readSql(
  new URL('./sql/common/integrity-check.sql', import.meta.url),
);
const readCatchesSchemaSql = readSql(
  new URL('./sql/guest-removal/read-catches-schema.sql', import.meta.url),
);

test('removing both opt-in values restores the original schema and preserves every existing row', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(enableForeignKeysSql);
  try {
    for (const file of (await readdir('drizzle'))
      .filter((f) => f.endsWith('.sql') && f < '0008')
      .sort())
      db.exec(await readFile(`drizzle/${file}`, 'utf8'));
    db.exec(seedGuestEraDataSql);
    const objects = () => db.prepare(listSchemaObjectsSql).all();
    const originalObjects = objects();
    const tables = originalObjects
      .filter((row) => row.type === 'table')
      .map((row) => row.name);
    const snapshot = () =>
      Object.fromEntries(
        tables.map((table) => [
          table,
          db.prepare(renderSql(dumpTableSql, { table })).all(),
        ]),
      );
    const originalRows = snapshot(),
      columns = db.prepare(listCatchColumnsSql).all();
    db.exec(await readFile('drizzle/0008_guest_public.sql', 'utf8'));
    db.exec(markPublicCatchSql);
    assert.deepEqual(
      db
        .prepare(listGuestFlagsSql)
        .all()
        .map((row) => row.guest_public),
      [1, 0],
    );
    db.exec(await readFile(`drizzle/${cleanupMigration}`, 'utf8'));
    assert.deepEqual(objects(), originalObjects);
    assert.deepEqual(db.prepare(listCatchColumnsSql).all(), columns);
    assert.deepEqual(snapshot(), originalRows);
    assert.deepEqual(db.prepare(foreignKeyCheckSql).all(), []);
    assert.equal(db.prepare(integrityCheckSql).get().integrity_check, 'ok');
    assert.ok(
      !db.prepare(readCatchesSchemaSql).get().sql.includes('guest_public'),
    );
  } finally {
    db.close();
  }
});

test('pre-deployment migration set excludes the destructive migration and removes temporary files', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'tsuri-cleanup-test-'));
  let temporary;
  try {
    const configPath = join(folder, 'wrangler.json');
    await writeFile(
      configPath,
      JSON.stringify({
        name: 'test',
        d1_databases: [
          { binding: 'DB', migrations_dir: join(process.cwd(), 'drizzle') },
        ],
      }),
    );
    await beforeDeployment(configPath, async (args) => {
      temporary = args.at(-1);
      const config = JSON.parse(await readFile(temporary, 'utf8'));
      const files = await readdir(config.d1_databases[0].migrations_dir);
      assert.ok(files.includes('0008_guest_public.sql'));
      for (const migration of cleanupMigrations)
        assert.ok(!files.includes(migration));
    });
    await assert.rejects(readFile(temporary), { code: 'ENOENT' });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('cleanup requires a recorded recovery point before applying SQL and verifies schema/foreign keys', async () => {
  const events = [];
  let query = 0;
  await afterDeployment(
    'environment.json',
    async (args) => {
      if (args.includes('execute')) {
        events.push('query');
        return JSON.stringify([
          {
            success: true,
            results: query++ === 0 ? [{ name: 'guest_public' }] : [],
          },
        ]);
      }
      if (args.includes('time-travel')) {
        events.push('backup');
        return JSON.stringify({ bookmark: '00000001-00000002-00000003' });
      }
      events.push('apply');
      return '';
    },
    async (bookmark) => {
      assert.ok(bookmark);
      events.push('record');
    },
  );
  assert.deepEqual(events, [
    'query',
    'backup',
    'record',
    'apply',
    'query',
    'query',
  ]);
  for (const fail of ['bookmark', 'record']) {
    const calls = [];
    await assert.rejects(
      afterDeployment(
        'environment.json',
        async (args) => {
          calls.push(args);
          return args.includes('execute')
            ? JSON.stringify([
                { success: true, results: [{ name: 'guest_public' }] },
              ])
            : JSON.stringify({
                bookmark: fail === 'bookmark' ? '' : 'safe-bookmark',
              });
        },
        async () => {
          throw Error('Recovery point could not be recorded');
        },
      ),
    );
    assert.ok(!calls.some((args) => args.includes('apply')));
  }
});

test('deployment verifies the login-required Worker before dropping the old guest column', async () => {
  const workflow = await readFile('.github/workflows/cloudflare.yml', 'utf8');
  const before = workflow.indexOf(
    'node scripts/cloudflare-migrations.mjs before',
  );
  const deploy = workflow.indexOf('wrangler deploy --config');
  const firstSmoke = workflow.indexOf('node scripts/cloudflare-smoke.mjs');
  const after = workflow.indexOf(
    'node scripts/cloudflare-migrations.mjs after',
  );
  const secondSmoke = workflow.indexOf(
    'node scripts/cloudflare-smoke.mjs',
    firstSmoke + 1,
  );
  const e2e = workflow.indexOf('pnpm run e2e:staging');
  assert.ok(
    before > 0 &&
      before < deploy &&
      deploy < firstSmoke &&
      firstSmoke < after &&
      after < secondSmoke &&
      secondSmoke < e2e,
  );
});
