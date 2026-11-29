import { registerHooks } from 'node:module';
import { readSql } from './read-sql.mjs';

// Drizzle Kit loads the TypeScript schema in Node, outside Vite.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (!specifier.startsWith('.') || !specifier.endsWith('.sql?raw')) {
      return nextResolve(specifier, context);
    }
    return {
      url: new URL(specifier, context.parentURL).href,
      shortCircuit: true,
    };
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('.sql?raw')) return nextLoad(url, context);
    const file = new URL(url);
    file.search = '';
    return {
      format: 'commonjs',
      source: `module.exports = ${JSON.stringify(readSql(file))};`,
      shortCircuit: true,
    };
  },
});
