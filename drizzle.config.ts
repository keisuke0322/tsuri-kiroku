import { defineConfig } from 'drizzle-kit';
import './scripts/register-raw-sql.mjs';

export default defineConfig({
  out: './drizzle',
  schema: './db/schema.ts',
  dialect: 'sqlite',
});
