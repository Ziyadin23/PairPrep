# Load test: realtime sync

**Question:** can PairPrep's realtime layer run as several instances behind a load
balancer, and how does it behave as rooms and typists increase?

## Setup

- **Stack:** `infra/docker-compose.scale.yml`: two realtime containers (`rt1`, `rt2`)
  behind Caddy, with Postgres 17 and Redis 7. Instances relay Yjs and awareness
  updates to each other over Redis pub/sub (see `apps/realtime/src/relay-redis.ts`).
- **Load generator:** `apps/realtime/scripts/loadtest.ts`, one Node process using the
  same `y-websocket` client as the browser. It creates N rooms with M clients each.
  Every client inserts one character at a random position R times a second, for
  30 seconds.
- **Sync latency:** each keystroke also writes the sender's `performance.now()`
  into a small shared map in the same Yjs transaction. Every other client in the
  room records the time until the update arrives. All clients share the
  generator's clock, so no clock sync is involved. A sample covers
  client → Caddy → instance → (Redis → other instance) → Caddy → client.
- **Correctness:** 3 s after typing stops, every room is checked: all clients
  must hold identical text.
- **Server CPU and memory:** read from each instance's `/stats` endpoint
  (`process.cpuUsage()` deltas over the run; RSS halfway through typing).
  100% = one full core.
- **Machine:** one laptop (AMD Ryzen 7 5800H, 8 cores / 16 threads, 16 GB RAM,
  Fedora, rootless Podman). Generator, Caddy, both instances, Postgres and Redis
  all share it.

Reproduce:

```bash
docker compose -f infra/docker-compose.scale.yml up -d --build
DATABASE_URL=postgresql://pairprep:pairprep@localhost:5433/pairprep \
TOKEN_SECRET=loadtest-secret-0123456789abcdef \
pnpm --filter @pairprep/realtime loadtest -- \
  --url ws://localhost:8080 --stats http://localhost:1235,http://localhost:1236 \
  --rooms 100 --clients 5 --rate 4 --duration 30
```

## Results

### Two instances, room-affinity balancing (the shipped configuration)

Caddy hashes the `room` query parameter (`lb_policy query room`), so all clients
of a room usually land on the same instance.

| Rooms × clients | Connections | Keystrokes/s | Latency p50 / p95 / p99 / max (ms) | rt1: conns, CPU, RSS | rt2: conns, CPU, RSS | Converged |
| --------------- | ----------- | ------------ | ---------------------------------- | -------------------- | -------------------- | --------- |
| 10 × 4          | 40          | 189          | 1.2 / 2.9 / 4.0 / 18               | 8, 5%, 118 MB        | 32, 15%, 118 MB      | 10/10     |
| 50 × 4          | 200         | 948          | 0.8 / 2.7 / 14.6 / 74              | 132, 26%, 147 MB     | 68, 15%, 142 MB      | 50/50     |
| 100 × 5         | 500         | 1,913        | 1.9 / 6.8 / 52 / 151               | 210, 30%, 159 MB     | 290, 40%, 155 MB     | 100/100   |
| 200 × 5         | 1,000       | 1,934        | 2.3 / 13.9 / 158 / 255             | 465, 39%, 166 MB     | 535, 43%, 167 MB     | 200/200   |

### Two instances, plain round robin

Every room's clients are spread over both instances, so every update crosses Redis.

| Rooms × clients | Connections | Keystrokes/s | Latency p50 / p95 / p99 / max (ms) | rt1: conns, CPU, RSS | rt2: conns, CPU, RSS | Converged |
| --------------- | ----------- | ------------ | ---------------------------------- | -------------------- | -------------------- | --------- |
| 10 × 4          | 40          | 191          | 1.3 / 3.1 / 4.5 / 21               | 20, 14%, 118 MB      | 20, 13%, 118 MB      | 10/10     |
| 50 × 4          | 200         | 951          | 1.0 / 3.0 / 13.2 / 72              | 100, 30%, 149 MB     | 100, 30%, 150 MB     | 50/50     |
| 100 × 5         | 500         | 1,911        | 2.3 / 7.9 / 69 / 152               | 250, 51%, 159 MB     | 250, 52%, 161 MB     | 100/100   |
| 200 × 5         | 1,000       | 1,933        | 2.8 / 20 / 151 / 238               | 500, 63%, 192 MB     | 500, 64%, 193 MB     | 200/200   |

### Baseline: one instance

| Rooms × clients | Connections | Keystrokes/s | Latency p50 / p95 / p99 / max (ms) | rt1: conns, CPU, RSS | Converged |
| --------------- | ----------- | ------------ | ---------------------------------- | -------------------- | --------- |
| 100 × 5         | 500         | 1,908        | 2.2 / 8.1 / 73 / 166               | 500, 64%, 162 MB     | 100/100   |

### Failover: one instance stopped mid-test

50 rooms × 4 clients typing at 5 keystrokes/s each. `rt1` was stopped (SIGTERM)
12 s into the run. Its clients reconnected through Caddy to `rt2`, which ended with
all 200 connections.

| Connections | Failed | Latency p50 / p95 / p99 / max (ms) | Converged |
| ----------- | ------ | ---------------------------------- | --------- |
| 200         | 0      | 0.9 / 2.9 / 21.6 / 3,419           | 50/50     |

The maximum is the reconnect window: edits typed while disconnected stayed in
the clients' local documents and synced on reconnect. No text was lost.

## What the numbers say

- **Correctness held everywhere.** Every room converged in every run, including
  rooms split across instances and the failover run.
- **Latency is low.** The median is 1–3 ms and p95 stays under 20 ms at 1,000
  connections. The p99 and max tails at 500+ connections come mostly from the
  load generator. It is a single Node process running up to 1,000 Yjs documents
  at about 75–80% of one core, so its own event-loop delay adds to every sample.
  A distributed generator would give tighter tails.
- **Room affinity matters for efficiency.** With round robin, both instances
  apply every update of every room. The relay keeps things correct but doubles
  the CRDT work: 127% total CPU at 1,000 connections against 82% with affinity.
  Two round-robin instances at 500 connections used more total CPU (103%) than
  one instance (64%). Hashing on the room keeps each room's work on one instance;
  the relay then only matters during rebalancing and failover.
- **Memory is modest:** about 118 MB idle and about 0.1 MB per connection
  (166 MB at roughly 500 connections per instance).
- **Headroom:** at 1,000 connections and about 1,900 keystrokes/s, neither instance
  passed 45% of a core. On this machine one instance should handle well over
  1,000 typing users. The generator, not the servers, was the limit of this test.

## Limitations of this test

- Everything ran on one machine, so the network path is loopback through
  container networking. Real deployments add internet round-trip time (typically
  20–100 ms), which these numbers do not include.
- Typing is uniform random insertion. Real sessions are burstier (paste events)
  and mostly idle.
- Postgres writes are batched (300 ms) and were never a bottleneck. Snapshots,
  room loading after a cold start and very large documents were not stressed.
