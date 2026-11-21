import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { ensureJournalSchema, getPostgres } from '../lib/postgres';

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
    'Report how the journal database connection looks: TLS in use, TLS version, server version, the server address, and whether it reached the primary',
  inputSchema: z.object({}),
  execute: async () => {
    const { rows } = await getPostgres().query(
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
      ...rows[0],
      sslmode: process.env.PGSSLMODE ?? null,
      host: process.env.POSTGRES_HOST ?? null,
    };
  },
});
