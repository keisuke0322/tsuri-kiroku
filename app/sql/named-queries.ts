export function namedQueries(source: string) {
  const [header, ...entries] = source.split(
    /^-- name: ([a-zA-Z0-9-]+)[ \t]*$/m,
  );
  if (header.trim() || entries.length === 0)
    throw Error('SQL definitions must start with a name comment.');

  const queries = new Map<string, string>();
  for (let i = 0; i < entries.length; i += 2) {
    const name = entries[i];
    const query = entries[i + 1].trim();
    if (!query || queries.has(name))
      throw Error(`Empty or duplicate SQL definition: ${name}`);
    queries.set(name, query);
  }

  return (name: string) => {
    const query = queries.get(name);
    if (!query) throw Error(`Missing SQL definition: ${name}`);
    return query;
  };
}
