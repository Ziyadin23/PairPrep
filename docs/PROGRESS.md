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

- **Phase 4 — Interview features:**
  - Original problem bank of 13 problems (easy to hard) with examples, constraints, hints, reference solutions and seeded hidden tests; generated starter code for JS, TS and Python, and stdin templates for Java, C++ and Go.
  - `GET /problems`, `GET /problems/:slug` (hints only with a host token), `GET /languages`, `POST /rooms/:id/submissions` (pass or fail per case; hidden cases never expose input or expected output), `GET`/`PUT /rooms/:id/notes` (host only).
  - TypeScript runs on Node after esbuild strips types (Piston's TS runtime is stuck on ES5).
  - Web: problem panel (picker, statement, examples, "Use starter code", revealed hints), Run tests with per-case results, shared timer, room chat, host-only interviewer panel (private notes with autosave, reveal hints).
  - Tests: bank consistency (83 unit tests), problems, submissions and notes API tests, starter code solving a problem in real Piston (JS, TS, Python), timer logic, Playwright for problems, test runs, chat, timer and interviewer mode.

- **Phase 5 — Scaling:**
  - Redis pub/sub relay between realtime instances (updates, awareness, sync requests for rooms loaded on another instance); updates stored once, by the receiving instance.
  - Connection counts per instance in Redis (with TTL), feeding a daily anonymous `peak_concurrent` metric; `/stats` endpoint with process CPU and memory.
  - Dockerfiles for web, api and realtime (`pnpm deploy`, Next standalone); Prisma client generated inside `packages/db`; web uses relative `/api` and `/ws`.
  - `infra/docker-compose.scale.yml`: two realtime instances behind Caddy with room-affinity balancing.
  - Load-test script and report (`docs/LOAD_TEST.md`): up to 1,000 connections and about 1,900 keystrokes/s, p50 2.3 ms, p95 14 ms, all rooms converged; failover with an instance stopped mid-test lost no text.
  - Tests: relay sync, concurrent edits across instances, cross-instance presence, unflushed updates reaching a newly loaded instance, store-once, connection totals.

- **Phase 6 — Replay and analytics:**
  - `GET /rooms/:id/history` (paged update log) and `GET /analytics/summary` (totals, last 30 days, users online now from realtime counts in Redis).
  - Replay page: play/pause, 1× to 16× speed, scrubber, elapsed time, chat as of each step; idle gaps capped at 2 s; checkpoints for fast seeking.
  - Stats page: stat tiles, four 30-day column charts with tooltips, table view. No trackers, no identifiers.
  - Tests: history paging and isolation, analytics totals and active users, replay timeline and diff logic, chart helpers, Playwright replay and stats.

- **Phase 7 — Deploy and document (prepared; waiting for a server):**
  - `infra/docker-compose.prod.yml`: Caddy (automatic HTTPS, security headers), web, api, realtime, Postgres, Redis, Piston on an internal network with no egress, a nightly `pg_dump` backup sidecar, log rotation, restart policies.
  - Deploy scripts: server bootstrap (Docker, firewall, deploy user), `deploy.sh` (pull, migrate, restart, health wait), `piston-setup.sh` (installs runtimes with temporary network access).
  - CI/CD: on `main`, build and push images to GHCR, then deploy over SSH and check the live health endpoints. It skips itself until deploy secrets exist.
  - Uptime workflow (every 15 minutes, opens and closes an outage issue).
  - The whole production stack was verified locally under Podman through Caddy over HTTPS: sync, code runs, tests, replay, stats, Piston isolation (no DNS), and a backup restore.
  - `docs/DEPLOY.md` and the final README (architecture, sync, sandboxing, scaling, load test, decisions, limitations).

- **Phase 8 — Run it on your own computer:**
  - `docker-compose.yml` at the root now runs the whole app from the prebuilt GHCR images behind Caddy on one port (default 8080), so Docker is the only requirement. The development dependencies moved to `docker-compose.dev.yml`.
  - First start generates the token-signing secret into a volume, applies migrations and installs the Piston runtimes (`PISTON_LANGUAGES` picks a subset).
  - Works over plain HTTP from other devices on the network: chat ids no longer need `crypto.randomUUID`, which browsers only offer on HTTPS and localhost.
  - Running a language whose runtime is not installed yet says so, instead of a generic error.
  - Verified under Podman with fresh volumes: room creation, joining, Python and TypeScript runs through the proxy.

## Next

- Optional: host it on a server (`docs/DEPLOY.md`). Needs a server address, SSH access and a domain; then set the repository homepage and the `SITE_URL` variable.

## Known issues

- Local Piston on rootless Podman needs the overlay in `infra/piston/` (no `cpuset` controller).
