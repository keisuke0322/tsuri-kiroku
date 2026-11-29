import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import currentTimestampSql from './sql/current-timestamp.sql?raw';

export const notes = sqliteTable('notes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  content: text('content').notNull().default(''),
  createdAt: text('created_at')
    .notNull()
    .default(sql.raw(currentTimestampSql.trim())),
});
