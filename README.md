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

## Code execution and its threat model

User code is untrusted. PairPrep runs it only inside a self-hosted
[Piston](https://github.com/engineer-man/piston) container. The API and realtime
servers never evaluate or spawn user code. The one transformation done outside
the sandbox is stripping TypeScript types with esbuild, which parses and
re-prints the code without running it.

```
Run button → API (auth, validation, rate limits) → BullMQ queue → worker → Piston → isolate sandbox
```

**What we defend against, and how**

| Threat                                                      | Defence                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Infinite loops, `sleep`                                     | 5 s wall-clock and 5 s CPU-time limit per run (compile: 10 s). Enforced by isolate; the process is killed.                                                                                                                                                       |
| Memory exhaustion                                           | 256 MB cgroup memory limit per run; reported as `MEMORY_LIMIT`.                                                                                                                                                                                                  |
| Fork bombs                                                  | At most 64 processes per run (cgroup pids limit); extra `fork()` calls fail.                                                                                                                                                                                     |
| Output flooding                                             | Piston kills the process past 64 KB of stdout/stderr; the API truncates again to 64 KB before storing or returning anything.                                                                                                                                     |
| Network access (exfiltration, attacks, crypto-mining pools) | Runs have no network namespace access (`PISTON_DISABLE_NETWORKING`). In production the Piston container also sits on an internal Docker network with no route out.                                                                                               |
| Reading host files or other runs' files                     | Each run gets a fresh isolate box with its own filesystem view, run as an unprivileged per-box UID; the box is wiped afterwards. File size is capped at 10 MB.                                                                                                   |
| Abuse through volume (DoS on the runner)                    | BullMQ queue with bounded concurrency (`RUN_CONCURRENCY`, default 4) and a cap on waiting jobs (`RUN_QUEUE_MAX`, then `503`). Redis token buckets per participant (10/min), per room (30/min) and per IP (40/min), checked atomically; `429` with `Retry-After`. |
| Oversized requests                                          | Code ≤ 64 KB and stdin ≤ 16 KB, validated by the API before queueing; JSON bodies ≤ 256 KB.                                                                                                                                                                      |
| Unauthenticated use                                         | Runs need a participant token signed by the API for that room.                                                                                                                                                                                                   |

**Residual risks and assumptions**

- Piston needs a privileged container to manage cgroups and namespaces. A kernel
  or isolate escape would give root on the Piston host. Mitigations: keep the
  host kernel patched, run nothing else sensitive on that host, and keep Piston
  off the public internet (only the API can reach it). For stronger isolation,
  run Piston on a separate VM or under gVisor.
- Hidden test inputs and outputs never leave the API, but a determined user can
  print their stdin to see a hidden input. Problems are for practice, not grading.
- Timing side channels and CPU contention between concurrent runs are not addressed.

The sandbox tests in `apps/api/test/sandbox.test.ts` exercise every row of the
table against a real Piston (infinite loop, sleep, huge output, fork bomb,
sockets, DNS, `fetch`, memory). CI runs them in the `sandbox` job.

**Local Piston on rootless Podman or Docker.** If systemd does not delegate the
`cpuset` cgroup controller to your user (common on Fedora), use the overlay that
skips it. Memory, CPU and process limits still apply.

```bash
docker compose -f docker-compose.yml -f infra/piston/docker-compose.rootless.yml up -d piston
infra/piston/install-packages.sh            # all six languages; needs outbound network once
```
