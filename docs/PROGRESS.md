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

## Next

- Phase 2 — Collaborative editor: realtime server, Yjs sync, Monaco binding, presence, persistence.

## Known issues

- None yet.
