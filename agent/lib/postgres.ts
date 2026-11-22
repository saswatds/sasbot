import { readFileSync } from 'node:fs';
import pg from 'pg';

export type Database = 'journal' | 'scratch';

const pools = new Map<Database, pg.Pool>();

export function postgresEnv(db: Database, suffix: string): string | undefined {
  return process.env[`POSTGRES_${db.toUpperCase()}_${suffix}`];
}

// PGSSLMODE is set only when every postgres entry is HA, so each pool reads
// its own entry's SSLMODE and SSLROOTCERT.
function sslConfig(db: Database): pg.PoolConfig['ssl'] {
  if (postgresEnv(db, 'SSLMODE') !== 'verify-full') return false;
  const rootCert = postgresEnv(db, 'SSLROOTCERT');
  return { rejectUnauthorized: true, ca: rootCert ? readFileSync(rootCert, 'utf8') : undefined };
}

export function getPostgres(db: Database = 'journal'): pg.Pool {
  let pool = pools.get(db);
  if (!pool) {
    pool = new pg.Pool({
      host: postgresEnv(db, 'HOST'),
      port: parseInt(postgresEnv(db, 'PORT') || '5432', 10),
      user: postgresEnv(db, 'USER'),
      password: postgresEnv(db, 'PASSWORD'),
      database: postgresEnv(db, 'DB'),
      ssl: sslConfig(db),
      max: 3,
      connectionTimeoutMillis: 5000,
    });
    pools.set(db, pool);
  }
  return pool;
}

let schemaReady: Promise<void> | null = null;

export function ensureJournalSchema(): Promise<void> {
  schemaReady ??= getPostgres('journal')
    .query(
      `CREATE TABLE IF NOT EXISTS journal_entries (
        id BIGSERIAL PRIMARY KEY,
        body TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`,
    )
    .then(() => undefined)
    .catch((err) => {
      schemaReady = null;
      throw err;
    });
  return schemaReady;
}

export async function ensureScratchSchema(): Promise<void> {
  await getPostgres('scratch').query(
    `CREATE TABLE IF NOT EXISTS scratch_items (
      id BIGSERIAL PRIMARY KEY,
      body TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
  );
}

export async function initPostgres(): Promise<void> {
  const results = await Promise.allSettled([ensureJournalSchema(), ensureScratchSchema()]);
  results.forEach((r, i) => {
    const db = i === 0 ? 'journal' : 'scratch';
    if (r.status === 'rejected') console.error(`postgres: create ${db} schema failed`, r.reason);
    else console.log(`postgres: ${db} schema ready`);
  });
}
