import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { ensureJournalSchema, getPostgres, postgresEnv } from '../lib/postgres';

export const addJournalEntry = createTool({
  id: 'add-journal-entry',
  description: 'Save a journal entry in the Postgres journal',
  inputSchema: z.object({
    body: z.string().describe('The journal entry text'),
  }),
  execute: async (input) => {
    await ensureJournalSchema();
    const { rows } = await getPostgres().query(
      'INSERT INTO journal_entries (body) VALUES ($1) RETURNING id, created_at',
      [input.body],
    );
    return { saved: true, id: rows[0].id, createdAt: rows[0].created_at };
  },
});

export const listJournalEntries = createTool({
  id: 'list-journal-entries',
  description: 'List the most recent journal entries from the Postgres journal',
  inputSchema: z.object({
    limit: z.number().int().min(1).max(100).optional().describe('How many entries to return, newest first'),
  }),
  execute: async (input) => {
    await ensureJournalSchema();
    const { rows } = await getPostgres().query(
      'SELECT id, body, created_at FROM journal_entries ORDER BY id DESC LIMIT $1',
      [input.limit ?? 20],
    );
    return { count: rows.length, entries: rows };
  },
});

export const databaseStatus = createTool({
  id: 'database-status',
  description:
    'Report how a Postgres database connection looks: TLS in use, TLS version, server version, the server address, and whether it reached the primary. journal is the high availability database; scratch is a single instance',
  inputSchema: z.object({
    database: z.enum(['journal', 'scratch']).optional().describe('Which database to check; defaults to journal'),
  }),
  execute: async (input) => {
    const db = input.database ?? 'journal';
    const { rows } = await getPostgres(db).query(
      `SELECT s.ssl,
              s.version AS tls_version,
              current_setting('server_version') AS server_version,
              inet_server_addr()::text AS server_addr,
              NOT pg_is_in_recovery() AS is_primary,
              (SELECT count(*) FROM pg_stat_replication) AS streaming_standbys
       FROM pg_stat_ssl s
       WHERE s.pid = pg_backend_pid()`,
    );
    return {
      database: db,
      ...rows[0],
      sslmode: postgresEnv(db, 'SSLMODE') ?? null,
      host: postgresEnv(db, 'HOST') ?? null,
    };
  },
});
