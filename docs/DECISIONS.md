# Design decisions

Each entry: the decision, the alternatives considered, and why.

---

### D1. Add `packages/db` for the Prisma schema and client

- **Alternatives:** schema inside `apps/api` with the realtime server calling the API over HTTP to persist updates; realtime server writing raw SQL with `pg`; schema inside `packages/shared`.
- **Why:** both services write to Postgres. A separate package gives one schema, one migration history and one generated client. Putting Prisma in `shared` would pull a server-only dependency into the web bundle. Persisting over HTTP would add latency and a failure mode to every keystroke batch.

### D2. Toolchain versions: TypeScript 5.9, NestJS 11, Prisma 6, Vitest 4, ESLint 9, Next.js 16, Tailwind 4, Node 22

- **Alternatives:** the newest majors (TypeScript 7, NestJS 12, Prisma 7/8, ESLint 10).
- **Why:** typescript-eslint and eslint-config-next support TypeScript below 6.1 only. NestJS 12 is ESM-only, and Prisma 7+ requires driver adapters and a new generator. The chosen versions are mature and work together with CommonJS server builds. Upgrading later is mechanical.

### D3. CommonJS for the server packages (`api`, `realtime`, `shared`, `db`)

- **Alternatives:** native ESM everywhere.
- **Why:** NestJS 11 and decorator metadata are most reliable on CommonJS. `yjs`, `y-protocols` and `lib0` ship CommonJS builds, so the realtime server loads a single copy of Yjs. The web app bundles `shared` either way.

### D4. Vitest everywhere, with `unplugin-swc` for NestJS

- **Alternatives:** Jest for the API and Vitest elsewhere.
- **Why:** one test runner and one config style. SWC emits the decorator metadata NestJS dependency injection needs (esbuild does not).

### D5. Capability URLs plus HMAC participant tokens instead of accounts

- **Alternatives:** anonymous sessions with server-side session storage; JWT library; full auth.
- **Why:** the brief asks for no signup. A 128-bit room ID is the capability to join. A separate 128-bit host key, stored only as a SHA-256 hash, proves the creator. A short signed token, verified with Node's `crypto`, lets the realtime server check access with no database lookup and lets the API key rate limits on a participant. A JWT library would add nothing for a single symmetric key.

### D6. Problems are versioned TypeScript, not database rows

- **Alternatives:** a `Problem` table plus a seed script.
- **Why:** the bank is static content that changes with code. Keeping it in files makes edits reviewable in pull requests and keeps hidden tests in server-only code. No admin UI is needed.

### D7. Problems use stdin/stdout with JSON lines

- **Alternatives:** function-signature harnesses generated for each language.
- **Why:** each test is "this input → this output", so one checker works for every language and nothing per language can go wrong. Inputs are one JSON value per line. Starter code for JavaScript, TypeScript and Python is generated from the problem's function signature: it parses the lines, calls `solve(...)` and prints JSON, so it still feels like writing a function. Java, C++ and Go originally got a generic stdin starter.
- **Amended by D49:** Java, C++ and Go now also receive typed function-signature starters with self-contained JSON-line I/O harnesses.

### D8. Shared state (language, problem, timer, chat, output, revealed hints) lives in the Yjs document

- **Alternatives:** separate REST/WebSocket channels for each feature.
- **Why:** one sync mechanism, one persistence path, and replay covers everything for free. The standard y-websocket protocol has no custom message types, so this also keeps the stock client. The exceptions are host notes (private, so served by the API) and hidden test data (server only).

### D9. Batched append-only update log plus snapshots; the log is kept for replay

- **Alternatives:** store only snapshots (no replay); store every single keystroke update (huge log); y-leveldb.
- **Why:** a 300 ms merge window cuts row count by about 10× and still gives smooth replay. Snapshots bound load time. The log is never rewritten, so replay is exact.

### D10. Self-host Monaco instead of loading it from a CDN

- **Alternatives:** the `@monaco-editor/react` default loader (jsDelivr).
- **Why:** the privacy rule says no third-party requests, and y-monaco needs the same Monaco instance the editor uses anyway.

### D11. pnpm 9

- **Alternatives:** pnpm 10.
- **Why:** pnpm 10 blocks dependency build scripts unless they are approved one by one, which adds friction for Prisma, esbuild and SWC without benefiting a project this size.

### D12. Development compose file at the repository root

- **Alternatives:** keep every compose file under `infra/`.
- **Why:** `docker compose up -d` in a fresh clone is the first command people try. The scaling and production files live in `infra/`, because they are only used on purpose.
- **Superseded by D43:** that first command now starts the whole app, and the development dependencies moved to `docker-compose.dev.yml`.

### D13. Name, room name and host key are entered on the landing page and kept in `localStorage`

- **Alternatives:** a separate "choose a name" step after creating a room; cookies.
- **Why:** creating a room and landing in it as host takes one form. Nothing identifying leaves the browser except the display name the user typed. A guest opening a link is asked for a name once, and it is remembered for later rooms.

### D14. Next.js standalone output is opt-in (`NEXT_OUTPUT=standalone`)

- **Alternatives:** always build standalone.
- **Why:** the Docker image wants the minimal standalone server, but `next start` (used by local runs and Playwright) refuses to serve a standalone build.

### D15. Bind mounts carry the SELinux `z` label

- **Alternatives:** document a workaround for Fedora and RHEL hosts.
- **Why:** without it, Podman and Docker on SELinux hosts cannot read the Postgres init script. The label does nothing on hosts without SELinux.

### D16. The realtime service is native ESM (amends D3)

- **Alternatives:** CommonJS like the API, with type workarounds for Yjs.
- **Why:** `yjs`, `y-protocols` and `lib0` publish ESM type definitions, which TypeScript rejects from CommonJS code. As ESM, the service loads exactly one copy of Yjs, which Yjs requires. The API stays CommonJS for NestJS.

### D17. The realtime server is written directly on `ws` + `y-protocols`

- **Alternatives:** `@y/websocket-server` or Hocuspocus.
- **Why:** persistence batching, compaction, token checks and the cross-instance relay (Phase 5) all hook into the update path. With about 300 lines of our own code, that path is explicit and testable. The browser still uses the stock `y-websocket` client, because the server speaks the standard protocol.

### D18. Close code 4401 for bad tokens, with automatic rejoin

- **Alternatives:** rejecting the HTTP upgrade with 401.
- **Why:** browsers hide the status of a failed upgrade, so the client can't tell an expired token from a network error. Accepting the socket and closing it with 4401 lets the web app fetch a fresh token and reconnect quietly.

### D19. Local copy in IndexedDB (`y-indexeddb`)

- **Alternatives:** in-memory only.
- **Why:** reconnect alone already keeps offline edits, but a reload or a closed tab while offline would lose them. IndexedDB keeps them until the next sync.

### D20. Late messages from a closing socket still count

- **Alternatives:** drop everything once a socket has closed.
- **Why:** a client that types and immediately closes the tab sends its last update just before the close. Document updates are idempotent and safe to apply. Only presence updates from closed sockets are ignored, so departed users don't reappear.

### D21. Rootless Piston overlay instead of requiring rootful Docker locally

- **Alternatives:** require rootful Docker for development; replace isolate with a custom runner.
- **Why:** the stock Piston entrypoint enables the `cpuset` controller, which rootless Podman and Docker usually don't have. A small alternative entrypoint (`infra/piston/`) skips only `cpuset` and keeps memory, CPU and process limits. CI and production use the stock image and entrypoint unchanged.

### D22. Sandbox tests use a real Piston and are opt-in (`SANDBOX_TESTS=1`)

- **Alternatives:** mock Piston only; always require Piston for `pnpm test`.
- **Why:** limits are only meaningful if the real sandbox enforces them, so a dedicated CI job boots Piston and runs the attacks through the full API path. The default test run uses a fake Piston, so it needs only Postgres and Redis and stays fast.

### D23. The BullMQ worker runs inside the API process by default

- **Alternatives:** a separate worker service from day one.
- **Why:** the worker only makes HTTP calls to Piston, so it is cheap. `RUN_WORKER=0` turns it off, letting separate worker processes (the same image) scale independently later. Requests wait for their own job with `waitUntilFinished`, which keeps the HTTP API synchronous and simple for the client.

### D24. The client that ran the code publishes the result to the room

- **Alternatives:** the API broadcasts results through the realtime server.
- **Why:** the result is already in that client's HTTP response, and the shared Yjs `output` map spreads it to everyone (and into replay) with no extra channel between API and realtime.
- **Superseded on trust by D46:** results still travel through the shared `output` map, but are now Ed25519-signed by the API (including SHA-256 hashes of code and stdin), so participants cannot forge or silently alter them.

### D25. Shared stdin is last-writer-wins

- **Alternatives:** a collaborative Y.Text with its own binding.
- **Why:** program input is short and rarely edited by two people at once. A plain string in the `meta` map with a textarea is far simpler.

### D26. TypeScript runs on Piston's Node runtime after esbuild strips its types

- **Alternatives:** Piston's TypeScript runtime; `typescript.transpileModule` in the API.
- **Why:** Piston's TypeScript package runs `tsc *.ts` with defaults (ES5 target and library) that can't be changed, so `String.includes`, `Map` iteration and spreading a `Set` all fail to compile. esbuild only parses and re-prints the code, in microseconds, and never executes it; the sandboxed Node 20 runtime then runs modern JavaScript. Syntax errors are still reported as compile errors. Type errors are not, like most interview editors.

### D27. Hidden test cases are generated from seeded generators and a reference solution

- **Alternatives:** hand-written expected outputs for every case.
- **Why:** writing large expected outputs by hand is error-prone (a unit test caught one wrong hand-written example while building the bank). Each problem keeps a few hand-written examples, checked against its reference solution in tests, plus deterministic generated cases that include edge cases and large inputs.

### D28. A test submission runs each case separately and stops early on compile errors and timeouts

- **Alternatives:** one sandbox run with a per-language harness that loops over all cases.
- **Why:** separate runs give an honest pass or fail and a time for each case, with no harness to maintain for each language. Stopping after a compile error or timeout keeps a broken submission from costing up to 15 × 5 seconds.
- **Amended by D48:** case 0 still runs alone first to stop early on compile errors, while remaining cases run with bounded concurrency (`SUBMISSION_CASE_CONCURRENCY`, default 3).

### D29. Anyone in the room can control the timer; only the host gets notes and hints

- **Alternatives:** host-only timer.
- **Why:** practice sessions often have no interviewer, so locking the timer to a host who may not be present would get in the way. Notes and hints are the interviewer's tools: notes stay on the API, and hints reach the room only when the host reveals them.

### D30. Room creation limit is configurable (`ROOMS_PER_MINUTE`)

- **Alternatives:** a fixed limit with a test-only bypass.
- **Why:** the end-to-end suite creates more rooms from one address than a real user would. The same knob lets operators tune abuse protection without a code change.

### D31. Redis pub/sub relay with one channel per room and a sync request on load

- **Alternatives:** sticky sessions (all clients of a room on one instance); y-redis; a shared Redis stream per room.
- **Why:** with pub/sub, any instance can serve any client, so correctness never depends on sticky routing and an instance can be drained at any time. In production (`infra/Caddyfile`, `infra/docker-compose.scale.yml`), Caddy also hashes the room query parameter to keep a room's clients on one instance when healthy (cutting total CPU by ~1/3 in load tests), while Redis pub/sub keeps rooms synced across rebalancing and failover. Instances subscribe only to rooms they have loaded. A newly loaded instance asks the others for updates that are not in Postgres yet, by sending its state vector. Pub/sub is fire-and-forget, but a lost message is not lost text: Yjs sync step 1/2 on the next reconnect fills any gap, and the originating instance has stored the update.

### D32. Each update is stored by the instance whose client sent it

- **Alternatives:** a leader per room; every instance stores everything (Yjs is idempotent).
- **Why:** no coordination is needed and the replay log has no duplicates. Compaction may run on several instances, which `@@unique([roomId, upToId])` makes harmless.

### D33. Prisma client generated inside `packages/db`; images built with `pnpm deploy`

- **Alternatives:** generate into `node_modules/@prisma/client`; copy the whole workspace into images.
- **Why:** `pnpm deploy --prod` produces a self-contained directory for one service with only its production dependencies. The generated client (with the musl engine for Alpine) is part of the `@pairprep/db` package, so it is copied too. The Prisma CLI is a production dependency of `@pairprep/db`, so the API image can run `migrate deploy`.

### D34. The web image uses relative endpoints (`/api`, `/ws`)

- **Alternatives:** bake the public domain into the build.
- **Why:** one image runs on any domain, because the browser resolves `/api` and `/ws` against the page origin and Caddy routes them. This also avoids CORS in production.

### D35. Replay is rebuilt in the browser from the raw update log

- **Alternatives:** the server renders text frames; video-style recording.
- **Why:** the log already holds everything, and applying a Yjs update takes microseconds. The browser downloads the log in pages, keeps a checkpoint every 250 steps so scrubbing backwards stays fast, and shows each step as a minimal edit in a read-only Monaco. Chat, language and problem replay too, because they live in the same document. The server only streams rows.

### D36. The replay link is a capability, like the room link

- **Alternatives:** require a participant token to view history.
- **Why:** anyone with the unguessable room link can already join and read the code, so gating replay behind a token would add friction without protecting anything.

### D37. A dashboard of daily counters, drawn with plain SVG

- **Alternatives:** a charting library; event-level analytics.
- **Why:** four counters a day need no event storage, and storing no events means there is nothing identifying to leak. The charts are 30 columns each, small multiples with one series each (so no legend and no second axis), with hover tooltips and a table view. A library would add weight for no gain.

### D38. Single-VPS Docker Compose with Caddy, images from GHCR, deploy over SSH

- **Alternatives:** Kubernetes; a PaaS; building on the server.
- **Why:** one server is enough for the expected load (see LOAD_TEST.md), and Compose keeps operations understandable. CI builds the images once, tags them with the commit SHA, and the server only pulls them, so deploys are fast and reproducible and `IMAGE_TAG=<sha> ./deploy.sh` rolls back. Caddy gives automatic HTTPS with almost no configuration.

### D39. Secrets live in GitHub and are written to the server's `.env` at deploy time

- **Alternatives:** a hand-maintained `.env` on the server; a secrets manager.
- **Why:** one source of truth (`gh secret set`), nothing secret in the repository, and the file on the server is rewritten with mode 600 on each deploy, so rotating a secret is "set it and re-run the deploy".

### D40. Piston gets network access only while its runtimes install

- **Alternatives:** keep Piston on a network with internet access; bake runtimes into a custom image.
- **Why:** in normal operation Piston sits on an internal Docker network with no route out, which backs up isolate's own network block. Runtimes need downloading once, so the deploy script connects Piston to the outbound network for that step only and disconnects it afterwards.

### D41. Uptime monitoring with a scheduled GitHub Actions workflow

- **Alternatives:** a self-hosted monitor on the same server; a third-party service.
- **Why:** a monitor on the same server can't report that server being down, and a third-party account wasn't available. The workflow checks `/`, `/api/health` and `/ws/health` every 15 minutes and keeps one outage issue open while they fail. DEPLOY.md suggests adding an external monitor for faster alerts.

### D42. Backups run in a sidecar container with `pg_dump`

- **Alternatives:** host cron; managed database snapshots.
- **Why:** it ships with the stack, needs no host configuration, and writes custom-format dumps that `pg_restore` can restore selectively. A restore round-trip was verified while preparing the deployment.

### D43. PairPrep runs on each user's own computer with `docker compose up -d`

- **Alternatives:** a hosted public instance; a desktop app; asking people to run it from source with Node.
- **Why:** running it locally costs nothing, needs no account or server, and keeps rooms and code on the user's machine. The root `docker-compose.yml` pulls the images CI already publishes to GHCR, so Docker is the only requirement and nothing is built. Caddy serves the web app, `/api` and `/ws` on one port over plain HTTP, so the same address works from the user's computer and from others on their network, and the invite link is right for whoever opened it. The production stack and deploy pipeline remain for anyone who wants to host it.

### D44. The local stack creates its own token secret

- **Alternatives:** a fixed default secret in the compose file; a setup script that writes `.env`.
- **Why:** a fixed secret would be the same on every installation, and a setup script would need separate versions for Windows and Unix. A one-off container writes 32 random bytes into a volume on first start, and the api and realtime containers wait for that file and read it. They wait instead of using `depends_on`, because Podman refuses to start containers that depend on a one-off container that has already exited.

### D45. Locally, Piston keeps network access, and isolate blocks it for runs

- **Alternatives:** the production arrangement (D40), where Piston sits on an internal network and is connected to the internet only while runtimes install.
- **Why:** that needs a script to connect and disconnect networks, which a plain `docker compose up` cannot do, and runtimes must download on first start. Each run is still cut off from the network by isolate (`PISTON_DISABLE_NETWORKING`); the sandbox tests check sockets, DNS and `fetch` against a Piston that has network access, as CI runs it.

### D46. Results and hints travel signed through the shared document; presence comes from the token

- **Alternatives:** the realtime server inspecting every Yjs update and rejecting changes to protected keys; a separate document per permission level; having the API write results into the room through Redis.
- **Why:** any participant can write to the shared document, so a candidate could write "13 of 13 tests passed" or a fake hint by hand. Checking Yjs updates key by key is fragile (an item's parent is often implied by its neighbours, not encoded), while a signature is simple to check. The API signs each run result, submission, custom test run and each hint it gives a host with an Ed25519 key derived from `TOKEN_SECRET`. Run/test envelopes also include `codeSha256` (and `stdinSha256` for free runs) so browsers flag when code was edited after the result was produced. Browsers fetch the public key from `/signing-key` and show a result or hint only if its signature is valid and it names their room. They verify with `@noble/curves`, because WebCrypto is missing on plain-HTTP pages such as `http://192.168.x.x` (D43). Presence is enforced on the realtime server instead: it replaces the `user` field of each awareness update with the token's claims, and a connection may only change its own awareness states (up to 2 client IDs). Each room is also capped at `MAX_ROOM_BYTES` (16 MB) of stored updates; crossing the cap closes connections with code `4413` after syncing the final document so browsers switch to a read-only view. Chat messages are still unsigned and could carry a false name; that is a known gap.

### D47. Server-synchronized clock (`GET /time`) for shared timer and runner busy state

- **Alternatives:** rely on each browser's `Date.now()`; run a server-side countdown tick per room.
- **Why:** browsers with clocks skewed by minutes disagreed on remaining interview time and could leave the shared "Running…" indicator stuck or prematurely unlocked. `GET /time` lets each browser compute a small offset once (with automatic retry on reconnect) using half the round-trip latency, so the timer (`{ durationMs, startedAt, remainingMs }`) and the 2-minute runner staleness check agree within a second across skewed machines without server-side per-room timers.

### D48. Bounded parallel test execution (`SUBMISSION_CASE_CONCURRENCY`) with serial case-0 preflight

- **Alternatives:** strictly sequential test cases; running every case in parallel at once; a custom multi-case loop inside each language harness.
- **Why:** sequential execution made compiled languages (C++, Java) slow across 10–15 cases because Piston compiles each request independently. Running case 0 alone first preserves immediate short-circuiting on compile errors, and running the remaining cases with bounded concurrency (`SUBMISSION_CASE_CONCURRENCY`, default 3) cuts wall-clock submission time ~2–3× while keeping Piston within `PISTON_MAX_CONCURRENT_JOBS` and preserving deterministic case order.

### D49. Typed JSON-line starter harnesses for Java, C++ and Go, plus per-language Piston thread overrides

- **Alternatives:** leave Java, C++ and Go with generic stdin templates; add third-party JSON libraries to Piston.
- **Why:** generic templates forced candidates in Java/C++/Go to spend interview minutes writing boilerplate JSON parsers. Self-contained harnesses in `starter.ts` (using `encoding/json` in Go and tiny zero-dependency JSON-line parsers/formatters in Java 15 and C++17) let every language start from a typed function signature while keeping the single stdin/stdout checker (D7). Testing against real Piston on multi-core hosts also uncovered `go run` exceeding `PISTON_MAX_PROCESS_COUNT=64` because Go spawns threads proportional to host cores; `PISTON_LIMIT_OVERRIDES` raises process limits for Go (256) and Java (128) only, keeping the tight 64-process fork-bomb cap for Python, JS and C++.

### D50. Dedicated signed `POST /rooms/:id/custom-tests` endpoint and room-synced custom cases

- **Alternatives:** run custom cases client-side by firing N sequential `POST /rooms/:id/runs` calls; keep custom tests local to one browser.
- **Why:** firing N separate run requests from the browser burned through per-participant rate limits and bypassed the signed `TestResults` diff view. A dedicated `POST /rooms/:id/custom-tests` endpoint executes up to 10 custom cases in one queued job (with the same case-0 compile short-circuit and `SUBMISSION_CASE_CONCURRENCY` worker pool), returns an Ed25519-signed `custom-test` envelope bound to `codeSha256`, and shares the interactive diff inspector. Storing cases in a room-synced `Y.Array('customTests')` lets both participants edit edge cases together.

### D51. Images build on a runner of their own architecture and are tagged together

- **Alternatives:** building arm64 under QEMU on an amd64 runner (what we did before); publishing amd64 only.
- **Why:** under QEMU, `pnpm install` crashed with an illegal instruction and then hung until the 6-hour job limit. The web image happened to build, so it became `latest` on its own and people ran a new web app against an old API and realtime server. Each image now builds on `ubuntu-24.04` and `ubuntu-24.04-arm` runners (free for public repositories) and is pushed as `<sha>-amd64` and `<sha>-arm64`. A final `publish` job, which needs all six builds, joins them into `<sha>` and then moves `latest` (or sets the version for a `v*` tag). Every job has a time limit.

### D52. Unsaved edits are retried until they are stored

- **Alternatives:** giving up after 10 attempts (what we did before); writing them to a local file or Redis.
- **Why:** each Yjs update builds on earlier ones, so dropping one makes every later row for that room unusable, and a database restart can easily outlast 10 attempts. Pending updates are merged on every attempt and count towards `MAX_ROOM_BYTES`, so memory stays bounded. A room is not unloaded while it has unsaved edits. A write that gets no answer within 10 seconds counts as failed; if it succeeds after all, the update is stored twice, which Yjs ignores. Edits are dropped only when the room itself was deleted, or when the process shuts down and 12 seconds of retries fail (containers get 20 seconds to stop); browsers still hold a copy then and send it when they reconnect.

### D53. Hidden tests fit in Piston's 100 KB request limit

- **Alternatives:** patching Piston to accept larger requests; generating large inputs inside the sandbox from a seed.
- **Why:** Piston parses requests with a fixed 100 KB limit that has no setting, and answers anything larger with an error. Four problems had larger hidden cases, so no solution could pass. Running a patched Piston would mean maintaining our own image, and generating inputs in the sandbox would put test data next to the code under test. Inputs are therefore limited to 64 KB as sent, which leaves room for the code. That still times out a nested Python loop over 16,000 numbers, but not every quadratic solution (faster languages, or Python built-ins such as `max` on a slice, can pass). A unit test checks the size, and the sandbox tests solve every problem in the bank against a real Piston.
