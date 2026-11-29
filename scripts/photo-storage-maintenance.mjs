/** Operator-only recovery; never releases a reservation while a writer can run. */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { readSql, renderSql } from './read-sql.mjs';

const readSettingsSql = readSql(
  new URL('./sql/photo-maintenance/read-settings.sql', import.meta.url),
);
const summarizeObjectsByStateSql = readSql(
  new URL(
    './sql/photo-maintenance/summarize-objects-by-state.sql',
    import.meta.url,
  ),
);
const listTopUsersSql = readSql(
  new URL('./sql/photo-maintenance/list-top-users.sql', import.meta.url),
);
const pauseUploadsSql = readSql(
  new URL('./sql/photo-maintenance/pause-uploads.sql', import.meta.url),
);
const readMaintenanceFlagSql = readSql(
  new URL('./sql/photo-maintenance/read-maintenance-flag.sql', import.meta.url),
);
const listInterruptedUploadsSql = readSql(
  new URL(
    './sql/photo-maintenance/list-interrupted-uploads.sql',
    import.meta.url,
  ),
);
const markInterruptedObjectDeletingSql = readSql(
  new URL(
    './sql/photo-maintenance/mark-interrupted-object-deleting.sql',
    import.meta.url,
  ),
);
const removeDeletedObjectRecordsSql = readSql(
  new URL(
    './sql/photo-maintenance/remove-deleted-object-records.sql',
    import.meta.url,
  ),
);
const countInterruptedUploadsSql = readSql(
  new URL(
    './sql/photo-maintenance/count-interrupted-uploads.sql',
    import.meta.url,
  ),
);
const resumeInventorySql = readSql(
  new URL('./sql/photo-maintenance/resume-inventory.sql', import.meta.url),
);

const exec = promisify(execFile);
const args = process.argv.slice(2),
  action = args[0],
  config = args[args.indexOf('--config') + 1];
if (
  !['usage', 'pause', 'cleanup', 'resume'].includes(action) ||
  !args.includes('--config') ||
  !config
) {
  throw Error(
    'Usage: node scripts/photo-storage-maintenance.mjs usage|pause|cleanup|resume --config CONFIG [--remote] [--quiesced]',
  );
}
const target = JSON.parse(await readFile(config, 'utf8'));
const bucket = target.r2_buckets?.find(
  (x) => x.binding === 'BUCKET',
)?.bucket_name;
if (
  !bucket ||
  target.d1_databases?.filter((x) => x.binding === 'DB').length !== 1
)
  throw Error('The config must identify this app’s DB and BUCKET.');
const location = args.includes('--remote') ? '--remote' : '--local';
const wrangler = resolve('node_modules/wrangler/bin/wrangler.js');

async function run(commands) {
  const { stdout } = await exec(
    process.execPath,
    [wrangler, ...commands, '--config', config, location],
    { maxBuffer: 8 * 1024 * 1024 },
  );
  return stdout;
}

async function query(sql) {
  const result = JSON.parse(
    await run(['d1', 'execute', 'DB', '--command', sql, '--json']),
  );
  if (result.some((r) => r.success === false))
    throw Error('D1 maintenance query failed');
  return result.flatMap((r) => r.results || []);
}

const literal = (value) => "'" + String(value).replaceAll("'", "''") + "'";
if (action === 'usage') {
  console.log(
    JSON.stringify(
      {
        settings: await query(readSettingsSql),
        states: await query(summarizeObjectsByStateSql),
        users: await query(listTopUsersSql),
      },
      null,
      2,
    ),
  );
} else if (action === 'pause') {
  await query(pauseUploadsSql);
  console.log(
    'New uploads paused. Existing writers must be stopped/drained before cleanup.',
  );
} else if (action === 'cleanup') {
  if (!args.includes('--quiesced'))
    throw Error(
      'Stop/drain every upload writer first, then pass --quiesced. Age alone is not proof that a writer has stopped.',
    );
  if (!(await query(readMaintenanceFlagSql))[0]?.maintenance)
    throw Error('Run pause before cleanup.');
  let deleted = 0;
  for (;;) {
    const rows = await query(listInterruptedUploadsSql);
    if (!rows.length) break;
    for (const row of rows) {
      const key = literal(row.object_key);
      await query(renderSql(markInterruptedObjectDeletingSql, { key }));
      // A failed R2 delete throws before accounting is released; rerun to retry.
      await run(['r2', 'object', 'delete', `${bucket}/${row.object_key}`]);
      await query(renderSql(removeDeletedObjectRecordsSql, { key }));
      deleted++;
    }
  }
  console.log(
    `Cleaned ${deleted} interrupted/failed uploads. Accounting remains charged until each R2 delete succeeds.`,
  );
} else {
  const pending = await query(countInterruptedUploadsSql);
  if (pending[0]?.n) throw Error('Finish cleanup before resuming.');
  await query(resumeInventorySql);
  console.log(
    'Uploads will resume after the next bounded inventory completes.',
  );
}
