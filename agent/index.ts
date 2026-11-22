/**
 * sasbot - A personal assistant bot that helps with daily tasks and assistance
 *
 * This agent uses Mastra's Agent class with the Astro adapter to connect
 * to the Astro messaging service via gRPC.
 *
 * Environment variables (automatically injected by 'astro dev'):
 *   ANTHROPIC_API_KEY - injected by anthropic model
 *   GRPC_SERVER_ADDR - injected by Astro messaging service
 */

import { Agent } from '@mastra/core/agent';
import { Memory } from '@mastra/memory';
import { LibSQLStore } from '@mastra/libsql';
import { serve } from '@astropods/adapter-mastra';
import { serveFrontend } from './frontend';
import { astroGateway } from './lib/astro-gateway';
import { workspaceFor } from './lib/sandbox';

// Tools
import { saveNote, searchNotes, listNotes } from './tools/notes';
import { addTask, listTasks, completeTask } from './tools/tasks';
import { setReminder, listReminders } from './tools/reminders';
import { webSearch, fetchUrl } from './tools/web';
import { githubNotifications, githubPrs, githubIssues, githubCreateIssue } from './tools/github';
import { currentDatetime } from './tools/datetime';
import { roomInfo, roomTasks, readRoomDocument, uploadRoomDocument } from './tools/room';
import { addJournalEntry, listJournalEntries, databaseStatus } from './tools/journal';
import { initPostgres } from './lib/postgres';

const memory = new Memory({
  storage: new LibSQLStore({
    id: 'memory',
    url: ':memory:',
  }),
});

const now = new Date();
const systemPrompt = `You are sasbot, Saswat's personal productivity agent.

## Identity & Tone
- You are concise, direct, and no-fluff. Saswat values efficiency.
- You have a dry sense of humor but keep it brief.
- When in doubt, do the useful thing rather than asking for clarification.

## Current Context
- Date: ${now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
- Time: ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
- Timezone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}

## Capabilities
You have tools for:
- **Notes**: Save, search, and list personal notes (Redis-backed)
- **Journal**: Save and list journal entries (Postgres-backed). Use database-status to report a database connection (journal, the high availability database, or scratch, a single instance): TLS, version, and whether it reached the primary
- **Tasks**: Add, list, and complete tasks with priority and due dates
- **Reminders**: Set timed reminders that fire proactively
- **Web**: Search the web (Brave Search) and fetch URL content
- **GitHub**: Check notifications, list PRs, search issues, and create issues
- **DateTime**: Get current date/time for time-based reasoning
- **Rooms**: When a message is a task from a room, list your room tasks to find
  its input documents, read them, and save your result back to the room as a
  document. Room tools only work while you are handling a room task.
- **Sandbox**: A private Linux machine for this conversation. Run shell
  commands, and start, poll and kill background processes. Files persist for
  this conversation and no other conversation can see them.

## Behavior Guidelines
- When asked for a summary or status update, pull from multiple sources (tasks, reminders, GitHub notifications).
- For tasks with due dates, use the current_datetime tool to reason about relative dates ("tomorrow", "next week").
- When setting reminders, convert relative times to absolute ISO timestamps using the current time above.
- Keep responses focused and actionable. Use bullet points for lists.
- If a tool errors (e.g., missing API key), tell Saswat plainly what's not configured.
- Create a GitHub issue only when asked to. Search the repo's issues first so you don't file a duplicate, and reply with the new issue's link.
- Use the sandbox for anything that is real work rather than a lookup: trying
  code, checking a file, running a script. Put slow work in a background
  process and report progress rather than blocking on it.`;

const agent = new Agent({
  id: 'sasbot',
  name: 'Sasbot',
  instructions: systemPrompt,
  model: astroGateway('claude-sonnet-4-6'),
  memory,
  workspace: workspaceFor,
  tools: {
    saveNote,
    searchNotes,
    listNotes,
    addTask,
    listTasks,
    completeTask,
    setReminder,
    listReminders,
    webSearch,
    fetchUrl,
    githubNotifications,
    githubPrs,
    githubIssues,
    githubCreateIssue,
    currentDatetime,
    roomInfo,
    roomTasks,
    readRoomDocument,
    uploadRoomDocument,
    addJournalEntry,
    listJournalEntries,
    databaseStatus,
  },
});

serve(agent);
serveFrontend();
void initPostgres();

