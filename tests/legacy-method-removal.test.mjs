import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile, readdir } from 'node:fs/promises';
import { cleanupMigrations } from '../scripts/cloudflare-migrations.mjs';
import { readSql, renderSql } from '../scripts/read-sql.mjs';

const enableForeignKeysSql = readSql(
  new URL('./sql/common/enable-foreign-keys.sql', import.meta.url),
);
const seedMethodEraDataSql = readSql(
  new URL(
    './sql/legacy-method-removal/seed-method-era-data.sql',
    import.meta.url,
  ),
);
const listTableNamesSql = readSql(
  new URL('./sql/legacy-method-removal/list-table-names.sql', import.meta.url),
);
const dumpTableSql = readSql(
  new URL('./sql/common/dump-table.sql', import.meta.url),
);
const listCatchColumnsSql = readSql(
  new URL('./sql/common/list-catch-columns.sql', import.meta.url),
);
const foreignKeyCheckSql = readSql(
  new URL('./sql/common/foreign-key-check.sql', import.meta.url),
);
const integrityCheckSql = readSql(
  new URL('./sql/common/integrity-check.sql', import.meta.url),
);
const readCatchMethodsSql = readSql(
  new URL(
    './sql/legacy-method-removal/read-catch-methods.sql',
    import.meta.url,
  ),
);
const insertCatchWithoutMethodSql = readSql(
  new URL(
    './sql/legacy-method-removal/insert-catch-without-method.sql',
    import.meta.url,
  ),
);

test('removing record-level method preserves catches and every related table', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(enableForeignKeysSql);
  try {
    for (const file of (await readdir('drizzle'))
      .filter((f) => f.endsWith('.sql') && f < '0011')
      .sort())
      db.exec(await readFile(`drizzle/${file}`, 'utf8'));
    db.exec(seedMethodEraDataSql);
    const tables = db
      .prepare(listTableNamesSql)
      .all()
      .map((r) => r.name);
    const snapshot = () =>
      Object.fromEntries(
        tables.map((table) => [
          table,
          db
            .prepare(renderSql(dumpTableSql, { table }))
            .all()
            .map((row) => {
              const value = { ...row };
              if (table === 'catches') delete value.method;
              return value;
            }),
        ]),
      );
    const before = snapshot();
    db.exec(await readFile('drizzle/0011_remove_legacy_method.sql', 'utf8'));
    assert.deepEqual(snapshot(), before);
    assert.equal(
      db
        .prepare(listCatchColumnsSql)
        .all()
        .some((r) => r.name === 'method'),
      false,
    );
    assert.deepEqual(db.prepare(foreignKeyCheckSql).all(), []);
    assert.equal(db.prepare(integrityCheckSql).get().integrity_check, 'ok');
    assert.throws(() => db.prepare(readCatchMethodsSql));
    // New writes work once the column is physically gone, without a rebuild.
    db.exec(insertCatchWithoutMethodSql);
  } finally {
    db.close();
  }
});

test('both destructive removals are deferred until after Worker verification', () => {
  assert.ok(cleanupMigrations.includes('0009_remove_guest_public.sql'));
  assert.ok(cleanupMigrations.includes('0011_remove_legacy_method.sql'));
});
