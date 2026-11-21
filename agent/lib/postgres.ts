import pg from 'pg';

let pool: pg.Pool | null = null;

// No ssl option: node-postgres reads PGSSLMODE from the environment, and Node
// trusts the CA in NODE_EXTRA_CA_CERTS. Astropods sets both for an HA entry.
export function getPostgres(): pg.Pool {
  if (!pool) {
    pool = new pg.Pool({
      host: process.env.POSTGRES_HOST,
      port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
      user: process.env.POSTGRES_USER,
      password: process.env.POSTGRES_PASSWORD,
      database: process.env.POSTGRES_DB,
      max: 3,
      connectionTimeoutMillis: 5000,
    });
  }
  return pool;
}

let schemaReady: Promise<void> | null = null;

export function ensureJournalSchema(): Promise<void> {
  schemaReady ??= getPostgres()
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
