# Progress

## Done

- **Phase 0 — Plan:** `docs/PLAN.md`, `docs/DECISIONS.md`, repository and license.
- **Phase 1 — Foundation:**
  - pnpm monorepo (`apps/web`, `apps/api`, `apps/realtime`, `packages/shared`, `packages/db`), shared ESLint, Prettier and TypeScript config.
  - `docker-compose.yml` with Postgres 17, Redis 7 and Piston.
  - `packages/shared`: language list, limits, zod schemas, types, room-ID parsing, HMAC participant tokens, output comparison.
  - `packages/db`: Prisma schema and first migration.
  - `apps/api`: `POST /rooms`, `GET /rooms/:id`, `POST /rooms/:id/join`, `GET /health`, Redis token-bucket rate limiter, anonymous daily counters.
  - `apps/web`: landing page with create-room and join-by-link, room gate (name prompt, join, host badge, copy invite link).
  - Tests: shared unit tests, API integration tests (Supertest, real Postgres and Redis), Playwright create/join flow.
  - GitHub Actions: lint, typecheck and tests with Postgres and Redis service containers, plus Playwright.

- **Phase 2 — Collaborative editor:**
  - `apps/realtime`: WebSocket server on `ws` + `y-protocols` speaking the standard y-websocket protocol; HMAC token check; per-connection message budget; heartbeat; batched append-only update log with compacted snapshots; rooms saved when empty and on shutdown; anonymous session counter.
  - `apps/web`: self-hosted Monaco (core plus syntax highlighting for the six languages) bound with y-monaco; remote cursors with names; participant list; shared language selector; connection badge; IndexedDB copy for offline reloads; automatic rejoin when a token expires.
  - Tests: realtime sync, concurrent edits, offline merge, presence, auth, persistence across restart, compaction, save on leave; Playwright two-context concurrent typing, presence, language sync, offline/reconnect, reload persistence.

- **Phase 3 — Code execution:**
  - `POST /rooms/:id/runs`: participant token, zod validation, Redis token buckets (participant, room, IP), BullMQ queue with bounded concurrency and a waiting cap, Piston client with limits (5 s run, 256 MB, 64 processes, 64 KB output, no network), result mapping (timeout, output limit, memory limit, compile/runtime errors), run metadata stored without code.
  - Piston service in docker-compose, package install script, rootless overlay; Piston status in `/health`.
  - Web: Run button and Ctrl/Cmd+Enter, shared stdin, shared output panel (status, exit code, time, stdout, stderr).
  - Tests: result mapping unit tests; API integration tests with a fake Piston (auth, validation, per-participant and per-room limits, concurrency cap, queue full, runner failure); sandbox tests against real Piston (infinite loop in Python and JS, sleep, huge output, fork bomb, sockets, DNS, fetch, memory, runtime error); Playwright run flow.
  - Threat model in the README.

## Next

- Phase 4 — Interview features: problem bank, hidden tests, timer, chat, interviewer mode.

## Known issues

- Local Piston on rootless Podman needs the overlay in `infra/piston/` (no `cpuset` controller).
