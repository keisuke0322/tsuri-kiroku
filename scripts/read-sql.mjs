import { readFileSync } from 'node:fs';

export function readSql(file) {
  return readFileSync(file, 'utf8').trim();
}

export function renderSql(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (!Object.hasOwn(values, name)) throw Error(`Missing SQL value ${name}`);
    return String(values[name]);
  });
}
