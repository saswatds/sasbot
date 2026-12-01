import { getPostgres } from '../../agent/lib/postgres.ts';

const db = getPostgres('scratch');
try {
  await db.query(`
    CREATE TABLE IF NOT EXISTS ingestion_runs (
      id BIGSERIAL PRIMARY KEY,
      kind TEXT NOT NULL,
      ran_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      details JSONB
    )
  `);
  await db.query('INSERT INTO ingestion_runs (kind, details) VALUES ($1, $2)', [
    'schedule',
    JSON.stringify({ at: new Date().toISOString() }),
  ]);
  console.log('schedule ingestion: run recorded');
} finally {
  await db.end();
}
