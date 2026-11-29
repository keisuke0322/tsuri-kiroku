import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { readSql } from '../scripts/read-sql.mjs';

const enableForeignKeysSql = readSql(
  new URL('./sql/common/enable-foreign-keys.sql', import.meta.url),
);
const insertProfileSql = readSql(
  new URL('./sql/multiple-fish/insert-profile.sql', import.meta.url),
);
const insertLegacyCatchSql = readSql(
  new URL('./sql/multiple-fish/insert-legacy-catch.sql', import.meta.url),
);
const insertLegacyPhotoSql = readSql(
  new URL('./sql/multiple-fish/insert-legacy-photo.sql', import.meta.url),
);
const readMigratedFishSql = readSql(
  new URL('./sql/multiple-fish/read-migrated-fish.sql', import.meta.url),
);
const readMigratedPhotoSpeciesSql = readSql(
  new URL(
    './sql/multiple-fish/read-migrated-photo-species.sql',
    import.meta.url,
  ),
);
const readFeaturedPhotoIdSql = readSql(
  new URL('./sql/common/read-featured-photo-id.sql', import.meta.url),
);

const db = new DatabaseSync(':memory:');
db.exec(enableForeignKeysSql);
for (const name of [
  '0000_slim_matthew_murdock.sql',
  '0001_cloudy_glorian.sql',
  '0002_dizzy_greymalkin.sql',
  '0003_green_lily_hollister.sql',
])
  db.exec(
    (await readFile('drizzle/' + name, 'utf8')).replaceAll(
      '--> statement-breakpoint',
      '',
    ),
  );
db.prepare(insertProfileSql).run('google:owner', '釣り人', '');
db.prepare(insertLegacyCatchSql).run(
  1,
  '2026-09-29',
  '海岸',
  'シロギス',
  4,
  21,
  'ちょい投げ',
  '',
  '2026-09-29T00:00:00Z',
  'google:owner',
);
db.prepare(insertLegacyPhotoSql).run(
  10,
  1,
  'catches/1/a',
  'image/jpeg',
  '2026-09-29T00:00:00Z',
);
db.exec(
  (await readFile('drizzle/0004_mushy_frightful_four.sql', 'utf8')).replaceAll(
    '--> statement-breakpoint',
    '',
  ),
);
assert.deepEqual(
  {
    ...db.prepare(readMigratedFishSql).get(),
  },
  { species: 'シロギス', count: 4, length: 21, sort_order: 0 },
);
assert.equal(db.prepare(readMigratedPhotoSpeciesSql).get().species, 'シロギス');
assert.equal(db.prepare(readFeaturedPhotoIdSql).get().featured_photo_id, 10);
console.log(
  'Multiple-fish migration preserved the existing species, count, length and photo representative.',
);
