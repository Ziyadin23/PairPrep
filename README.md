# PairPrep

Real-time pair-programming rooms for coding interview practice.

Create a room and share the link. Everyone in the room edits the same code in
real time with live cursors, picks a language, runs the code in a sandbox, and
works through a practice problem against a shared timer. Afterwards, the room
can be replayed keystroke by keystroke to see how the solution was written.

- No signup: the room link is the invitation; guests pick a display name.
- One shared Monaco editor per room (Yjs CRDT), with presence, cursors and
  selections; survives reconnects and offline edits.
- JavaScript, TypeScript, Python, Java, C++ and Go, run in self-hosted
  [Piston](https://github.com/engineer-man/piston) with strict limits.
- 13 original practice problems with examples and hidden tests, a shared timer,
  room chat, and an interviewer mode with private notes and hints.
- Replay of any room's history, and an anonymous usage dashboard. No trackers.

## Quick start

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/)
   (Windows, macOS) or [Docker Engine](https://docs.docker.com/engine/install/)
   (Linux), and start it.
2. Get PairPrep and start it:

   ```bash
   git clone https://github.com/Ziyadin23/PairPrep.git
   cd PairPrep
   docker compose up -d
   ```

   No git? On GitHub choose **Code → Download ZIP**, unzip it, open a terminal
   in that folder and run `docker compose up -d`.

3. Open **http://localhost:8080**, enter **Your name** and click **Create room**.
4. Click **Copy invite link** and send it to your partner. For the link to work
   on their device, open PairPrep at your computer's network address first (see
   [Pair with someone](#pair-with-someone)).
5. Pick a problem and a language, write code together, then click **Run** or
   **Run tests**.

To stop it, run `docker compose stop`; to start it again, `docker compose up -d`.
The first start takes a few minutes while the language runtimes download. For a
faster first start, create a file named `.env` in the folder containing
`PISTON_LANGUAGES=python node` (Python, JavaScript and TypeScript only).

Rooms, code and history stay on your computer.

## Run it on your computer

You need only [Docker](https://docs.docker.com/get-docker/) (Docker Desktop on
Windows and macOS). There is nothing to install or build: the images come
prebuilt from GitHub.

```bash
git clone https://github.com/Ziyadin23/PairPrep.git
cd PairPrep
docker compose up -d
```

Open **http://localhost:8080** and create a room.

The first start downloads the app images (about 1.4 GB) and the language
runtimes for the code runner (about 5 GB with every language), which takes a few
minutes. Until a language's runtime is in place, running code in it shows "not
installed in the code runner yet". To watch the download:

```bash
docker compose logs -f piston-setup
```

To install fewer languages and save space, create a `.env` file next to
`docker-compose.yml` before the first start, for example
`PISTON_LANGUAGES=python node` (Python, JavaScript and TypeScript, about 1.2 GB).
The choices are `node` (JavaScript and TypeScript), `python`, `java`, `gcc`
(C++) and `go`. To add a language later, add it to the list and run
`docker compose up -d` again.

### Pair with someone

The invite link uses whatever address you opened PairPrep at. `localhost` only
works on your own computer, so open PairPrep at an address the other person can
reach too, then copy the link.

- **Same Wi-Fi or office network:** find your computer's local IP address (for
  example `192.168.1.20`) and open `http://192.168.1.20:8080`. If your firewall
  asks, allow incoming connections on port 8080.
- **Over the internet:** put a tunnel in front of port 8080. For example,
  `cloudflared tunnel --url http://localhost:8080` prints a temporary public
  HTTPS address, or both of you can join the same [Tailscale](https://tailscale.com)
  network. Anyone who has the address can create rooms and run code on your
  computer, so stop the tunnel when you finish.

### Everyday commands

| To                                   | Run                                           |
| ------------------------------------ | --------------------------------------------- |
| Stop PairPrep                        | `docker compose stop`                         |
| Start it again                       | `docker compose up -d`                        |
| Update to the latest version         | `docker compose pull && docker compose up -d` |
| See the logs                         | `docker compose logs -f`                      |
| Delete everything, rooms and history | `docker compose down -v`                      |

Rooms and their history are kept in Docker volumes on your computer between
restarts. Optional settings go in `.env` next to `docker-compose.yml`:

| Setting            | Default | What it does                                                  |
| ------------------ | ------- | ------------------------------------------------------------- |
| `PAIRPREP_PORT`    | `8080`  | The port PairPrep is served on.                               |
| `PISTON_LANGUAGES` | all     | Runtimes to install, separated by spaces (see above).         |
| `PAIRPREP_VERSION` | latest  | Image tag to run: `latest`, or a commit SHA to pin a version. |

### Notes

- **x86-64 only.** The images are built for x86-64 (Intel and AMD) computers.
  Apple Silicon Macs run them through emulation, which is untested and may not
  work for the code runner.
- **Windows:** use Docker Desktop with the WSL 2 backend (the default).
- **Linux with rootless Docker or Podman:** if the code runner fails with a
  `cpuset` error, add the overlay that skips that cgroup controller:
  `docker compose -f docker-compose.yml -f infra/piston/docker-compose.rootless.yml up -d`
  (with Podman, `podman compose` or `podman-compose` work the same way).
- **The code runner (Piston) runs as a privileged container**, which it needs to
  create a sandbox for each run. Every run still has no network access and strict
  time, memory and process limits. See
  [How code execution is sandboxed](#how-code-execution-is-sandboxed).

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        W["Next.js app<br/>Monaco + y-monaco<br/>y-websocket, y-indexeddb"]
    end
    subgraph Server["Docker Compose (your computer or a server)"]
        C["Caddy<br/>routing, HTTPS on a server"]
        WEB["web<br/>Next.js"]
        API["api<br/>NestJS"]
        RT["realtime<br/>ws + y-protocols<br/>(1..n instances)"]
        Q[("BullMQ queue")]
        PG[("Postgres<br/>rooms, update log,<br/>snapshots, metrics")]
        R[("Redis<br/>rate limits, queue,<br/>pub/sub relay")]
        P["Piston<br/>isolate sandboxes<br/>no network"]
    end
    W -- "HTTPS /" --> C --> WEB
    W -- "HTTPS /api" --> C --> API
    W -- "WSS /ws (Yjs sync + awareness)" --> C --> RT
    API --> PG
    API --> R
    API -- "enqueue / wait" --> Q
    Q -. stored in .-> R
    API -- "worker: execute" --> P
    RT -- "append-only log, snapshots" --> PG
    RT <-- "updates, awareness" --> R
```

| Package           | What it is                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| `apps/web`        | Next.js (App Router), Tailwind, Monaco bound to Yjs with y-monaco                                   |
| `apps/realtime`   | Node WebSocket server speaking the standard Yjs sync and awareness protocols                        |
| `apps/api`        | NestJS: rooms, participant tokens, problems, code runs (BullMQ → Piston), notes, history, analytics |
| `packages/shared` | Types, zod schemas, limits, token signing                                                           |
| `packages/db`     | Prisma schema, migrations and client                                                                |

The full design (data model, endpoints, message flow) is in [docs/PLAN.md](docs/PLAN.md).

## Development

To work on PairPrep itself, run the apps from source. Requirements: Node 22,
pnpm 9, and Docker (or Podman with `podman-compose`).

```bash
cp .env.example .env
docker compose -f docker-compose.dev.yml up -d   # Postgres, Redis, Piston
node infra/piston/install-packages.mjs      # language runtimes for Piston (once)
pnpm install
pnpm build:packages
pnpm db:migrate
pnpm dev                                    # web :3000, api :4000, realtime :1234
```

Open http://localhost:3000 and create a room. Checks:

```bash
pnpm lint && pnpm typecheck && pnpm test     # unit + integration (needs Postgres and Redis)
SANDBOX_TESTS=1 pnpm --filter @pairprep/api exec vitest run test/sandbox.test.ts   # real Piston
pnpm build && pnpm --filter @pairprep/web e2e                                      # Playwright
```

## How sync works

Each room is one Yjs document: the code (`Y.Text`), plus shared maps for the
language, problem, timer, stdin and last output, and arrays for chat and
revealed hints. The browser uses the stock `y-websocket` provider. The realtime
server speaks the same wire protocol (sync step 1/2, updates, awareness), so
nothing on the client is custom.

- **Joining:** the API issues a short-lived HMAC-signed participant token. The
  realtime server checks it on connect, so it needs no database lookup.
- **Editing:** Yjs is a CRDT. Concurrent edits merge deterministically without a
  central lock, and every client ends with identical text. The Playwright suite
  has two browsers typing at the same moment to prove it.
- **Presence:** names, colours, cursors and selections travel over the awareness
  protocol and are never persisted.
- **Reconnects and offline edits:** the provider reconnects with backoff, and
  sync step 1/2 exchanges exactly what each side is missing. Edits are also kept
  in IndexedDB, so a reload while offline loses nothing.
- **Persistence:** the server batches each room's updates every 300 ms into an
  append-only log in Postgres, and writes a compacted snapshot every 200 rows.
  Rooms load from the latest snapshot plus the rows after it, so they survive
  restarts. The log is never rewritten, which is what makes replay exact.
- **Replay:** the browser downloads the log and re-applies it step by step, with
  checkpoints for fast scrubbing.

## How code execution is sandboxed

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
docker compose -f docker-compose.dev.yml -f infra/piston/docker-compose.rootless.yml up -d piston
node infra/piston/install-packages.mjs      # all languages; needs outbound network once
```

## Scaling

Realtime instances keep only an in-memory cache of the rooms they serve, so any
number can run behind a load balancer. They relay Yjs and awareness updates to
each other over Redis pub/sub, one channel per room. An instance that loads a
room asks the others for anything not yet in Postgres. Each update is stored once,
by the instance whose client sent it. Caddy hashes on the room id, so a room's
clients usually share an instance and each update is applied once. The relay
keeps rooms correct during rebalancing or when an instance goes down.

Code execution scales separately: the BullMQ worker runs with bounded
concurrency and can move into its own processes (`RUN_WORKER=0` on the API).

## Load-test results

Two realtime instances behind Caddy on one laptop (Ryzen 7 5800H). Full method
and tables are in [docs/LOAD_TEST.md](docs/LOAD_TEST.md).

| Rooms × clients | Connections | Keystrokes/s | Sync latency p50 / p95 | Server CPU (per instance) | Rooms converged |
| --------------- | ----------- | ------------ | ---------------------- | ------------------------- | --------------- |
| 50 × 4          | 200         | 948          | 0.8 ms / 2.7 ms        | 26% and 15% of a core     | 50/50           |
| 100 × 5         | 500         | 1,913        | 1.9 ms / 6.8 ms        | 30% and 40%               | 100/100         |
| 200 × 5         | 1,000       | 1,934        | 2.3 ms / 13.9 ms       | 39% and 43%               | 200/200         |

When one instance was stopped in the middle of a run, its clients reconnected to
the other and no text was lost. Hashing on the room cut total CPU by about a
third compared with round robin.

## Design decisions

Every significant choice is recorded with its alternatives in
[docs/DECISIONS.md](docs/DECISIONS.md). The main ones:

- **Capability links plus signed tokens instead of accounts.** 128-bit room IDs,
  a hashed host key for the creator, and HMAC participant tokens.
- **Our own realtime server on `ws` + `y-protocols`**, so batching, compaction,
  auth and the relay hook into one explicit update path, while the browser keeps
  the standard client.
- **Everything shared lives in the Yjs document** (language, timer, chat, output,
  hints), so one sync path covers it all and replay includes it for free.
- **An append-only log kept forever, plus snapshots:** exact replay and bounded
  load time.
- **Problems as stdin/stdout JSON lines**, so one checker works for every
  language. Hidden cases come from seeded generators and reference solutions.
- **TypeScript has its types stripped by esbuild and runs on Node**, because
  Piston's TypeScript runtime is stuck on an ES5 target.
- **Daily anonymous counters only** for analytics, with no events and no identifiers.

## Hosting on a server (optional)

To run PairPrep on a public server instead of your own computer, there is a
production Compose stack for a single VPS (Caddy with automatic HTTPS, nightly
Postgres backups, health checks, uptime monitoring) and a CI/CD pipeline
(test → build images → deploy over SSH). Both are described in
[docs/DEPLOY.md](docs/DEPLOY.md).

## Known limitations

- **Presence names are not verified.** The token fixes who may join, but a
  client can show a different name in its cursor label. The shared output and
  stdin can also be edited by any participant. Fine for practice rooms, not for
  assessments.
- **The shared timer uses each browser's clock**, so clients with skewed clocks
  can differ by a few seconds.
- **The host key lives in the creator's browser.** Clearing site data on that
  device loses host status for the room.
- **TypeScript type errors are not reported**, only syntax errors (see above).
- **Piston runs privileged.** See the residual risks under sandboxing.
- **One machine:** Postgres and Redis are single points of failure. On a server,
  backups stay there unless you copy them off; the local setup makes no backups.
- **The local setup serves plain HTTP.** That is fine on your own computer and
  network; use a tunnel that adds HTTPS (see above) to reach it over the internet.
- **No retention job yet:** rooms and their history are kept until removed by
  hand. Replay loads at most 50,000 steps.
- **No Content-Security-Policy header yet.** Monaco's workers and inline styles
  need a carefully tuned policy.
- **Load tests ran on one machine**, without real network latency (see the report).

## Progress

Status by phase is in [docs/PROGRESS.md](docs/PROGRESS.md).

## License

[MIT](LICENSE)
