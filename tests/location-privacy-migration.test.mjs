import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile, readdir } from 'node:fs/promises';
import { readSql } from '../scripts/read-sql.mjs';

const enableForeignKeysSql = readSql(
  new URL('./sql/common/enable-foreign-keys.sql', import.meta.url),
);
const insertProfileSql = readSql(
  new URL('./sql/location-privacy/insert-profile.sql', import.meta.url),
);
const insertLegacyCatchSql = readSql(
  new URL('./sql/location-privacy/insert-legacy-catch.sql', import.meta.url),
);
const insertLegacyPositionSql = readSql(
  new URL('./sql/location-privacy/insert-legacy-position.sql', import.meta.url),
);
const readCatchSql = readSql(
  new URL('./sql/location-privacy/read-catch.sql', import.meta.url),
);
const readCatchPositionSql = readSql(
  new URL('./sql/location-privacy/read-catch-position.sql', import.meta.url),
);
const setUnknownVisibilitySql = readSql(
  new URL('./sql/location-privacy/set-unknown-visibility.sql', import.meta.url),
);

const db = new DatabaseSync(':memory:');
db.exec(enableForeignKeysSql);
for (const file of (await readdir('drizzle'))
  .filter((f) => f.endsWith('.sql') && f < '0007')
  .sort())
  db.exec(await readFile(`drizzle/${file}`, 'utf8'));
db.prepare(insertProfileSql).run('owner', '釣り人');
db.prepare(insertLegacyCatchSql).run(
  '2026-10-08',
  '三浦海岸',
  'アジ',
  2,
  'owner',
);
db.prepare(insertLegacyPositionSql).run(35.123, 139.456, 'gps');
const previous = db.prepare(readCatchSql).get(),
  position = db.prepare(readCatchPositionSql).get();
db.exec(await readFile('drizzle/0007_location_visibility.sql', 'utf8'));
const { location_visibility, public_latitude, public_longitude, ...after } = db
  .prepare(readCatchSql)
  .get();
assert.deepEqual(after, { ...previous });
assert.deepEqual(db.prepare(readCatchPositionSql).get(), position);
assert.equal(location_visibility, 'area');
assert.equal(public_latitude, null);
assert.equal(public_longitude, null);
assert.throws(() => db.prepare(setUnknownVisibilitySql).run());
db.close();
console.log(
  'Location privacy migration preserved legacy names/coordinates without generating a public area.',
);
