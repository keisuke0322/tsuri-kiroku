import { sql } from 'drizzle-orm';
import {
  integer,
  real,
  sqliteTable,
  text,
  index,
  primaryKey,
  check,
} from 'drizzle-orm/sqlite-core';
import photoSettingsSingletonSql from './sql/photo-settings-singleton.sql?raw';
import photoSettingsUsedBytesSql from './sql/photo-settings-used-bytes.sql?raw';
import photoSettingsGlobalLimitSql from './sql/photo-settings-global-limit.sql?raw';
import photoSettingsUserLimitSql from './sql/photo-settings-user-limit.sql?raw';
import photoUserUsedBytesSql from './sql/photo-user-used-bytes.sql?raw';
import photoObjectSizeSql from './sql/photo-object-size.sql?raw';
import photoObjectStateSql from './sql/photo-object-state.sql?raw';

export const profiles = sqliteTable('profiles', {
  userId: text('user_id').primaryKey(),
  displayName: text('display_name').notNull(),
  bio: text('bio').notNull().default(''),
});
export const dataMigrations = sqliteTable('data_migrations', {
  name: text('name').primaryKey(),
  ownerId: text('owner_id').notNull(),
});
export const catches = sqliteTable(
  'catches',
  {
    locationVisibility: text('location_visibility', {
      enum: ['area', 'exact', 'private'],
    })
      .notNull()
      .default('area'),
    publicLatitude: real('public_latitude'),
    publicLongitude: real('public_longitude'),
    photosDeleting: integer('photos_deleting').notNull().default(0),
    ownerId: text('owner_id').references(() => profiles.userId),
    id: integer('id').primaryKey({ autoIncrement: true }),
    date: text('date').notNull(),
    location: text('location').notNull(),
    species: text('species').notNull(),
    count: integer('count').notNull(),
    length: real('length'),
    memo: text('memo').notNull().default(''),
    created_at: text('created_at').notNull().default(''),
    featuredPhotoId: integer('featured_photo_id'),
  },
  (table) => [index('idx_catches_owner_date').on(table.ownerId, table.date)],
);
export const catchFish = sqliteTable(
  'catch_fish',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    catchId: integer('catch_id')
      .notNull()
      .references(() => catches.id, { onDelete: 'cascade' }),
    species: text('species').notNull(),
    count: integer('count').notNull(),
    length: real('length'),
    sortOrder: integer('sort_order').notNull(),
  },
  (table) => [
    index('idx_catch_fish_catch_id').on(table.catchId),
    index('idx_catch_fish_species').on(table.species),
  ],
);
export const catchPhotos = sqliteTable(
  'catch_photos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    catchId: integer('catch_id')
      .notNull()
      .references(() => catches.id, { onDelete: 'cascade' }),
    objectKey: text('object_key').notNull(),
    contentType: text('content_type').notNull(),
    createdAt: text('created_at').notNull(),
    species: text('species'),
  },
  (table) => [index('idx_catch_photos_catch_id').on(table.catchId)],
);

export const catchLikes = sqliteTable(
  'catch_likes',
  {
    catchId: integer('catch_id')
      .notNull()
      .references(() => catches.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.catchId, table.userId] })],
);

export const authSessions = sqliteTable(
  'auth_sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at').notNull(),
  },
  (table) => [index('idx_auth_sessions_expires').on(table.expiresAt)],
);
export const oauthTransactions = sqliteTable(
  'oauth_transactions',
  {
    stateHash: text('state_hash').primaryKey(),
    verifier: text('verifier').notNull(),
    nonce: text('nonce').notNull(),
    expiresAt: integer('expires_at').notNull(),
  },
  (table) => [index('idx_oauth_transactions_expires').on(table.expiresAt)],
);

// The usage triggers and reservation/attachment guards are in 0005_photo_storage.sql.
export const photoStorageSettings = sqliteTable(
  'photo_storage_settings',
  {
    id: integer('id').primaryKey(),
    initialized: integer('initialized').notNull().default(0),
    maintenance: integer('maintenance').notNull().default(0),
    inventoryCursor: text('inventory_cursor'),
    usedBytes: integer('used_bytes').notNull().default(0),
    globalLimitBytes: integer('global_limit_bytes')
      .notNull()
      .default(8000000000),
    userLimitBytes: integer('user_limit_bytes').notNull().default(100000000),
  },
  () => [
    check(
      'photo_settings_singleton',
      sql.raw(photoSettingsSingletonSql.trim()),
    ),
    check('photo_settings_used', sql.raw(photoSettingsUsedBytesSql.trim())),
    check('photo_settings_global', sql.raw(photoSettingsGlobalLimitSql.trim())),
    check('photo_settings_user', sql.raw(photoSettingsUserLimitSql.trim())),
  ],
);
export const photoStorageUsers = sqliteTable(
  'photo_storage_users',
  {
    ownerId: text('owner_id').primaryKey(),
    usedBytes: integer('used_bytes').notNull().default(0),
  },
  () => [check('photo_user_used', sql.raw(photoUserUsedBytesSql.trim()))],
);
export const photoStorageObjects = sqliteTable(
  'photo_storage_objects',
  {
    objectKey: text('object_key').primaryKey(),
    ownerId: text('owner_id'),
    catchId: integer('catch_id'),
    byteSize: integer('byte_size').notNull(),
    state: text('state', {
      enum: ['reserved', 'stored', 'deleting'],
    }).notNull(),
    inventorySeen: integer('inventory_seen').notNull().default(0),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_photo_storage_owner').on(table.ownerId),
    index('idx_photo_storage_catch').on(table.catchId),
    index('idx_photo_storage_state').on(table.state),
    check('photo_object_size', sql.raw(photoObjectSizeSql.trim())),
    check('photo_object_state', sql.raw(photoObjectStateSql.trim())),
  ],
);

// Positions are deliberately separate from the shared catches query.
export const fishingSpots = sqliteTable(
  'fishing_spots',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    latitude: real('latitude').notNull(),
    longitude: real('longitude').notNull(),
    favorite: integer('favorite').notNull().default(0),
  },
  (table) => [index('idx_fishing_spots_owner').on(table.ownerId)],
);
export const catchPositions = sqliteTable('catch_positions', {
  catchId: integer('catch_id')
    .primaryKey()
    .references(() => catches.id, { onDelete: 'cascade' }),
  spotId: integer('spot_id').references(() => fishingSpots.id, {
    onDelete: 'set null',
  }),
  latitude: real('latitude').notNull(),
  longitude: real('longitude').notNull(),
  source: text('source', { enum: ['gps', 'map', 'saved'] }).notNull(),
});

// Master gear is private; catch combinations hold public, immutable-by-default snapshots.
export const gear = sqliteTable(
  'gear',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    name: text('name').notNull(),
    manufacturer: text('manufacturer').notNull().default(''),
    model: text('model').notNull().default(''),
    spec: text('spec').notNull().default(''),
    memo: text('memo').notNull().default(''),
    favorite: integer('favorite').notNull().default(0),
    retired: integer('retired').notNull().default(0),
  },
  (t) => [index('idx_gear_owner').on(t.ownerId)],
);

export const gearSets = sqliteTable(
  'gear_sets',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    targetSpecies: text('target_species').notNull().default(''),
    method: text('method').notNull().default(''),
    gearJson: text('gear_json').notNull(),
    favorite: integer('favorite').notNull().default(0),
    retired: integer('retired').notNull().default(0),
  },
  (t) => [index('idx_gear_sets_owner').on(t.ownerId)],
);

export const catchCombinations = sqliteTable(
  'catch_combinations',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    catchId: integer('catch_id')
      .notNull()
      .references(() => catches.id, { onDelete: 'cascade' }),
    setId: integer('set_id').references(() => gearSets.id),
    setName: text('set_name').notNull().default(''),
    method: text('method').notNull().default(''),
    gearJson: text('gear_json').notNull(),
    speciesJson: text('species_json').notNull(),
    signature: text('signature').notNull(),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [
    index('idx_combinations_catch').on(t.catchId, t.sortOrder),
    index('idx_combinations_set').on(t.setId, t.catchId),
    index('idx_combinations_signature').on(t.signature, t.catchId),
  ],
);
