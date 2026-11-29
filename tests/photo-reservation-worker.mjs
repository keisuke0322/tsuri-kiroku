import { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';
import { readSql } from '../scripts/read-sql.mjs';

const db = new DatabaseSync(workerData.path);
const load = (path) => readSql(new URL(path, import.meta.url));
db.exec(load('./sql/photos/wait-for-database-lock.sql'));

try {
  db.exec(load('./sql/photos/begin-write-transaction.sql'));
  db.prepare(load('./sql/photos/set-race-limits.sql')).run();
  db.prepare(load('./sql/photos/insert-race-reservation.sql')).run(
    workerData.key,
  );
  db.exec(load('./sql/common/commit.sql'));
  parentPort.postMessage('ok');
} catch (error) {
  db.exec(load('./sql/common/rollback.sql'));
  parentPort.postMessage(error.message);
} finally {
  db.close();
}
