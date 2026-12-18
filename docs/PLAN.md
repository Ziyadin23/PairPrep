# PairPrep — Plan

PairPrep gives a small group a shared room for practising coding interviews.
Everyone in a room edits the same code in real time, sees each other's cursors,
runs the code in a sandbox, works on a practice problem against a shared timer,
and can replay afterwards how the solution was written.

This document is the blueprint. Choices and the alternatives considered are in
[DECISIONS.md](./DECISIONS.md); current status is in [PROGRESS.md](./PROGRESS.md).

---

## 1. Folder structure

```
PairPrep/
├── apps/
│   ├── web/                 Next.js (App Router) + Tailwind + Monaco + y-monaco
│   │   ├── src/app/         routes: /, /r/[roomId], /r/[roomId]/replay, /stats
│   │   ├── src/components/  editor, presence, output, problem, chat, timer panels
│   │   ├── src/lib/         API client, Yjs room hook, local identity
│   │   └── e2e/             Playwright tests
│   ├── api/                 NestJS REST API
│   │   ├── src/rooms/       create/fetch/join rooms, host notes, history for replay
│   │   ├── src/runs/        run + submit endpoints, BullMQ queue/worker, Piston client
│   │   ├── src/problems/    original problem bank (with hidden tests) + endpoints
│   │   ├── src/ratelimit/   Redis token bucket (Lua)
│   │   ├── src/analytics/   anonymous daily counters
│   │   └── test/            Supertest integration tests
│   └── realtime/            Node WebSocket server (ws + y-protocols)
│       ├── src/             room registry, sync/awareness, persistence, Redis relay
│       └── test/            protocol, persistence and relay tests
├── packages/
│   ├── shared/              types, zod schemas, constants, token signing, language list
│   └── db/                  Prisma schema, migrations and the generated client
├── docker-compose.yml       the whole app on your own computer (prebuilt images)
├── docker-compose.dev.yml   local dev: Postgres, Redis, Piston
├── infra/
│   ├── docker-compose.scale.yml  2 realtime instances behind Caddy (Phase 5)
│   ├── docker-compose.prod.yml   single-VPS production stack (Phase 7)
│   ├── Caddyfile                 production reverse proxy + HTTPS
│   ├── backup/                   nightly pg_dump backup script
│   ├── deploy/                   server bootstrap, deploy, and Piston setup scripts
│   └── piston/                   Piston config, rootless overlay, and package installer
├── scripts/                 load-test script (`load-test.mjs`)
├── docs/                    PLAN, DECISIONS, PROGRESS, DEPLOY, LOAD_TEST
└── .github/workflows/       CI and deploy
```

`packages/db` is a fifth workspace package next to the four in the brief: both
the API and the realtime server write to Postgres, so the Prisma schema and
client live in one place that both import (see DECISIONS.md).

## 2. Identity and access (no signup)

- **Room ID**: 16 bytes from `crypto.randomBytes` encoded as base64url
  (22 characters, 128 bits). The ID is the capability: whoever has the link can join.
- **Host key**: on room creation the API returns a second 128-bit secret, the
  host key, exactly once. Only its SHA-256 hash is stored. The creator's browser
  keeps it in `localStorage`; presenting it on join grants the `host` role.
- **Participant token**: `POST /rooms/:id/join` with a display name returns a
  short-lived token (HMAC-SHA256 over `{roomId, participantId, name, color, role, exp}`).
  The realtime server verifies it on WebSocket upgrade, and the API requires it
  for runs, submissions and host-only endpoints. Both services share `TOKEN_SECRET`.
- Run rate limits are keyed on the participant ID, the room ID and the client IP,
  so minting new tokens does not bypass the per-IP limit.

## 3. Prisma schema

```prisma
model Room {
  id           String   @id @db.VarChar(32)
  name         String   @db.VarChar(80)
  hostKeyHash  String   @db.Char(64)
  createdAt    DateTime @default(now())
  lastActiveAt DateTime @default(now())

  updates   DocUpdate[]
  snapshots DocSnapshot[]
  runs      CodeRun[]
  note      HostNote?

  @@index([lastActiveAt])
}

/// Append-only log of Yjs updates. `id` is a global sequence; ordering within a
/// room is by id. Each row is a small batch of client updates merged together.
model DocUpdate {
  id        BigInt   @id @default(autoincrement())
  roomId    String   @db.VarChar(32)
  data      Bytes
  createdAt DateTime @default(now())
  room      Room     @relation(fields: [roomId], references: [id], onDelete: Cascade)

  @@index([roomId, id])
}

/// Compacted state: the merge of every DocUpdate of the room with id <= upToId.
model DocSnapshot {
  id        BigInt   @id @default(autoincrement())
  roomId    String   @db.VarChar(32)
  upToId    BigInt
  data      Bytes
  createdAt DateTime @default(now())
  room      Room     @relation(fields: [roomId], references: [id], onDelete: Cascade)

  @@unique([roomId, upToId])
}

/// Metadata about a code run. Code and output are not stored.
model CodeRun {
  id            String    @id @default(uuid())
  roomId        String    @db.VarChar(32)
  participantId String    @db.VarChar(32)
  language      String    @db.VarChar(20)
  kind          RunKind
  status        RunStatus
  exitCode      Int?
  durationMs    Int?
  passed        Int?
  total         Int?
  createdAt     DateTime  @default(now())
  room          Room      @relation(fields: [roomId], references: [id], onDelete: Cascade)

  @@index([roomId, createdAt])
}

/// Interviewer's private notes, visible to the host only.
model HostNote {
  roomId    String   @id @db.VarChar(32)
  content   String   @default("")
  updatedAt DateTime @updatedAt
  room      Room     @relation(fields: [roomId], references: [id], onDelete: Cascade)
}

/// Anonymous counters, one row per day and metric (rooms_created, sessions,
/// runs, peak_concurrent). No user identifiers.
model DailyMetric {
  day    DateTime @db.Date
  metric String   @db.VarChar(32)
  value  Int      @default(0)

  @@id([day, metric])
}

enum RunKind   { RUN TEST }
enum RunStatus { OK WRONG_ANSWER RUNTIME_ERROR COMPILE_ERROR TIMEOUT OUTPUT_LIMIT MEMORY_LIMIT REJECTED INTERNAL_ERROR }
```

Problems are not in the database. The bank is versioned TypeScript in
`apps/api/src/problems/bank/`, so hidden test cases stay on the server.

## 4. The shared Yjs document

One `Y.Doc` per room, with these top-level types:

| Name          | Type                       | Contents                                                                                            |
| ------------- | -------------------------- | --------------------------------------------------------------------------------------------------- |
| `code`        | `Y.Text`                   | The editor buffer, bound to Monaco by y-monaco                                                      |
| `meta`        | `Y.Map`                    | `language`, `problemSlug`, `stdin`, `timer` (`{ durationMs, startedAt, remainingMs }`, server time) |
| `chat`        | `Y.Array<ChatMessage>`     | `{ id, name, color, text, ts }`, capped at the last 500                                             |
| `output`      | `Y.Map`                    | `running` (`{ by, kind, at }` in server time) and `latest` (Ed25519-signed result envelope)         |
| `hints`       | `Y.Array<SignedPayload>`   | Ed25519-signed hints the host has revealed to the room                                              |
| `customTests` | `Y.Array<CustomTestEntry>` | Shared custom input/expected test cases (`{ id, input, expected }`, capped at 10)                   |

Presence is **not** in the document. It travels over the awareness protocol:
`{ user: { id, name, color, role }, cursor }`, with the cursor and selection set by y-monaco and
the `user` object enforced on the realtime server from the participant's verified token.
The host's private notes are not in the document either: the API stores them
and serves them only to the host.

## 5. API endpoints

| Method | Path                      | Auth / Limits                       | Purpose                                                                    |
| ------ | ------------------------- | ----------------------------------- | -------------------------------------------------------------------------- |
| GET    | `/health`                 | —                                   | Readiness (database, Redis, Piston, queue depth)                           |
| GET    | `/health/live`            | —                                   | Liveness probe (process up, no dependency checks)                          |
| GET    | `/time`                   | —                                   | Server timestamp (`{ now }`) for client clock sync (timer & running state) |
| GET    | `/signing-key`            | —                                   | Ed25519 public key used to verify signed run/test outputs and host hints   |
| POST   | `/rooms`                  | IP rate limit                       | Create a room → `{ room, hostKey }`                                        |
| GET    | `/rooms/:id`              | —                                   | Room metadata                                                              |
| POST   | `/rooms/:id/join`         | IP rate limit                       | `{ displayName, hostKey? }` → `{ token, participant }`                     |
| GET    | `/rooms/:id/history`      | IP rate limit                       | Paged update log for replay: `?after=<id>&limit=`                          |
| GET    | `/rooms/:id/notes`        | host token + IP rate limit          | Private interviewer notes                                                  |
| PUT    | `/rooms/:id/notes`        | host token + IP rate limit          | Save notes                                                                 |
| POST   | `/rooms/:id/runs`         | participant token + run rate limits | Run code with optional stdin → signed result                               |
| POST   | `/rooms/:id/submissions`  | participant token + run rate limits | Run code against a problem's hidden tests → signed per-case pass/fail      |
| POST   | `/rooms/:id/custom-tests` | participant token + run rate limits | Run code against custom input/expected cases → signed per-case pass/fail   |
| GET    | `/languages`              | —                                   | Supported languages                                                        |
| GET    | `/problems`               | —                                   | Problem list (slug, title, difficulty, tags)                               |
| GET    | `/problems/:slug`         | optional host token                 | Statement, examples, starter code; signed hints only with a host token     |
| GET    | `/analytics/summary`      | —                                   | Anonymous counters for the stats page (15 s cache)                         |

Tokens are sent as `Authorization: Bearer <token>`. Errors use a consistent
`{ statusCode, error, message }` shape. Request bodies are validated with zod
schemas from `packages/shared`.

## 6. WebSocket message flow

The realtime server speaks the standard y-websocket wire format, so the stock
`y-websocket` `WebsocketProvider` is the client. Each binary message starts with a
varint type: `0` sync (step 1, step 2, update) and `1` awareness.

```mermaid
sequenceDiagram
    autonumber
    participant A as Browser A (y-monaco + WebsocketProvider)
    participant RT1 as Realtime instance 1
    participant R as Redis pub/sub
    participant RT2 as Realtime instance 2
    participant B as Browser B
    participant PG as Postgres

    A->>RT1: WS upgrade /rooms/:id?token=…
    RT1->>RT1: verify HMAC token (room, expiry)
    alt room not loaded on this instance
        RT1->>PG: latest snapshot + updates after it
        RT1->>R: SUBSCRIBE room:id, PUBLISH sync-request(stateVector)
        R-->>RT2: sync-request
        RT2-->>R: update (diff that RT1 is missing) + awareness
        R-->>RT1: apply with origin "redis"
    end
    RT1->>A: sync step 1 (server state vector)
    A->>RT1: sync step 2 (what server is missing) + sync step 1
    RT1->>A: sync step 2 (what A is missing)
    RT1->>A: awareness (all known peers)

    Note over A,B: editing
    A->>RT1: sync update (keystrokes)
    RT1->>RT1: Y.applyUpdate, broadcast to local conns
    RT1->>R: PUBLISH update
    R-->>RT2: update
    RT2->>B: sync update
    RT1-->>PG: batched INSERT DocUpdate (every ~300 ms)
    A->>RT1: awareness (cursor moved)
    RT1->>R: PUBLISH awareness
    RT2->>B: awareness

    Note over A,RT1: disconnect
    A--xRT1: socket closed
    RT1->>RT1: remove A's awareness state → broadcast + PUBLISH
    RT1-->>PG: flush pending, compact if over threshold
```

**Reconnects and offline edits.** `WebsocketProvider` reconnects with
exponential backoff. Edits made while offline stay in the local `Y.Doc`
(and in IndexedDB through `y-indexeddb`, so a reload doesn't lose them). On
reconnect the sync step 1/2 exchange sends each side exactly the updates the
other is missing. Yjs is a CRDT, so concurrent edits merge without conflicts
and without losing text.

## 7. Persistence and replay

**Write path (realtime server).**

1. Every update a client sends is applied to the in-memory doc and appended
   to the room's pending buffer. Only updates that come from a local client
   connection are buffered: an update relayed from Redis was already stored by
   the instance that received it.
2. A flush runs every 300 ms (and when the last client leaves, and on shutdown).
   It merges the buffer with `Y.mergeUpdates` and inserts one `DocUpdate` row.
   This keeps the log small, about 3 rows per second per active room at most,
   while staying fine-grained enough for replay.
3. **Compaction**: when a room has more than 200 log rows after its latest
   snapshot, the server reads that snapshot plus the rows after it, merges them
   with `Y.mergeUpdates` and inserts a new `DocSnapshot` with `upToId = max(id)`.
   `@@unique([roomId, upToId])` makes concurrent compactions harmless.
   Log rows are **kept** (append-only) because replay needs them. A retention job
   can later delete rows older than N days; replay of those rooms would then
   start from the oldest remaining snapshot.

**Load path.** The server loads the latest snapshot and the rows with
`id > upToId`, then applies them in order to a fresh `Y.Doc`. Load cost is bounded
by the snapshot size plus 200 rows. Rooms survive a server restart: anything
flushed is in Postgres, and anything unflushed is still in some client's local doc,
which sync step 2 sends back.

**Replay.** `GET /rooms/:id/history` returns the log in pages
(`{ id, ts, update: base64 }`). The replay page applies updates in order to a
fresh `Y.Doc` (up to 50,000 steps, with a checkpoint every 250 steps) and renders
the `code` text in a read-only Monaco editor. Play/pause and 1×/2×/4×/8×/16×
speed schedule each step using the real gap between timestamps, with idle gaps
capped at 2 s. A scrubber jumps by restoring the nearest checkpoint and
re-applying forward.

## 8. Code execution

```
Run button → POST /rooms/:id/runs → rate limits (Redis token buckets)
           → BullMQ queue "runs" (bounded concurrency) → worker → Piston /api/v2/execute
           → normalised result { status, stdout, stderr, exitCode, durationMs }
           → HTTP response → client writes it to the shared `output` map
```

- User code runs **only** inside Piston, never on the API or realtime hosts.
- Limits: run timeout 5 s, compile timeout 10 s, memory 256 MB,
  output capped at 64 KB (Piston kills the process; the API also truncates),
  max processes per run (fork bombs hit the cap), no network (Piston's own
  `nosocket` plus the Piston container sitting on an internal Docker network
  with no route out).
- Concurrency: a BullMQ worker with `RUN_CONCURRENCY` (default 4). If the
  queue already holds more than `RUN_QUEUE_MAX` waiting jobs, the API responds
  `503` right away instead of queueing more.
- Rate limits (token bucket in a Lua script, so it is atomic): per participant
  10 runs/min, per room 30 runs/min, per IP 40 runs/min. Responds `429` with `Retry-After`.
- Submissions run each test case as a separate execution (stdin in, stdout
  compared after normalisation) and report pass/fail per case. Case 0 runs alone
  first so a compile error skips the rest immediately; remaining cases run with
  bounded concurrency (`SUBMISSION_CASE_CONCURRENCY`, default 3) and preserve
  deterministic case order. Expected output and input of hidden cases never
  leave the server. Custom test runs (`POST /rooms/:id/custom-tests`) follow
  the same execution and Ed25519 signing path.

## 9. Scaling (Phase 5)

Realtime instances keep only an in-memory cache of the rooms they serve. They
sit behind Caddy, which hashes the `room` query parameter, so a room's clients
usually share one instance and each update is applied once. Correctness does not
depend on that routing. Each instance subscribes to `pairprep:room:<id>` while it
has the room loaded, and relays three message kinds: `update`, `awareness` and
`sync-request`. A small header `{ kind, instanceId }` lets an instance ignore its
own messages. Each update is stored only by the instance whose client produced
it. When an instance loads a room, it publishes its state vector, and peers
reply with whatever it lacks that has not reached Postgres yet. Results are in
[LOAD_TEST.md](./LOAD_TEST.md).

## 10. Analytics (anonymous)

The services increment counters in `DailyMetric`: `rooms_created` (API),
`sessions` (API, one per participant join; reconnects and extra tabs reuse the
token and are not counted), `runs` (API) and
`peak_concurrent` (realtime: each instance reports its connection count to Redis
every 10 s, and the daily peak is a `GREATEST` upsert). No IPs, names or
identifiers are stored with metrics. There are no third-party scripts.

## 11. Testing strategy

| Layer       | Tool                       | Covers                                                                       |
| ----------- | -------------------------- | ---------------------------------------------------------------------------- |
| shared      | Vitest                     | ID and token helpers, schemas, output normalisation                          |
| api         | Vitest + Supertest         | Endpoints against real Postgres and Redis, rate limits, queue, Piston mocked |
| api sandbox | Vitest against real Piston | Infinite loop, huge output, fork bomb, network access, memory                |
| realtime    | Vitest                     | Sync between clients, persistence across restart, compaction, Redis relay    |
| web         | Playwright                 | Create/join flow, two contexts typing at once, reconnect, run, replay        |

CI runs lint, typecheck and unit/integration tests with Postgres and Redis
service containers, plus Playwright end to end, plus a sandbox job that boots Piston.

## 12. Phases

0. Plan (this document), repository setup.
1. Foundation: monorepo, compose, shared types, rooms API, landing page, CI.
2. Collaborative editor: realtime server, Monaco binding, presence, persistence, e2e.
3. Code execution: queue, Piston, limits, rate limits, sandbox tests.
4. Interview features: problem bank, hidden tests, timer, chat, interviewer mode.
5. Scaling: Redis relay, 2 instances behind a load balancer, load test.
6. Replay and analytics pages.
7. Deploy: production compose, Caddy HTTPS, backups, health checks, CI/CD, README.
