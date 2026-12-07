# PairPrep

Real-time pair-programming rooms for coding interview practice.

Create a room, share the link, and edit the same code together with live cursors,
run it in a sandbox, solve a practice problem against a timer, and replay the
session afterwards.

Work in progress: see [docs/PLAN.md](docs/PLAN.md) and [docs/PROGRESS.md](docs/PROGRESS.md).

## Quick start

Requirements: Node 22, pnpm 9, Docker (or Podman with `podman-compose`).

```bash
cp .env.example .env
docker compose up -d postgres redis
pnpm install
pnpm build:packages
pnpm db:migrate
pnpm dev          # web on :3000, api on :4000
```

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm --filter @pairprep/web e2e`.

## License

[MIT](LICENSE)
