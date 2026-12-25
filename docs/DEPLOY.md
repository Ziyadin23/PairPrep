# Deploying PairPrep

PairPrep runs as one Docker Compose stack on a single Linux server (a VPS or an
AWS EC2 instance). Caddy terminates HTTPS with an automatic Let's Encrypt
certificate. Every push to `main` that passes CI builds images, pushes them to
GitHub Container Registry and deploys them over SSH.

```
GitHub Actions: [lint/typecheck/test, e2e, sandbox] (parallel) → build & push multi-arch images → deploy over SSH
                └─ sandbox-compiled (Java, C++, Go — main / weekly / manual, non-blocking)
Server (/opt/pairprep): caddy → web, api, realtime ─ postgres, redis, piston (no network), backup
```

## What you need

- A server with Ubuntu 22.04/24.04 or Debian 12, 2+ vCPU, 4 GB RAM and 20 GB
  of disk. The host must use cgroup v2 (the default on these releases) because
  Piston's sandbox needs it.
- A domain (or subdomain) with an **A record pointing at the server**.
- Ports 22, 80 and 443 open.

## One-time setup

1. **Create a deploy key** on your machine:

   ```bash
   ssh-keygen -t ed25519 -f pairprep_deploy -N '' -C pairprep-deploy
   ```

2. **Prepare the server**, from the same folder on your machine. This installs
   Docker, opens the firewall, creates the `deploy` user with that key, and
   creates `/opt/pairprep`:

   ```bash
   ssh root@203.0.113.10 "curl -fsSL https://raw.githubusercontent.com/Ziyadin23/PairPrep/main/infra/deploy/bootstrap-server.sh \
     | bash -s -- '$(cat pairprep_deploy.pub)'"
   ```

   If you log in as a user with `sudo` instead of root (`ubuntu` on EC2), use
   `sudo bash` in place of `bash`.

3. **Add the deploy secrets** to the repository:

   ```bash
   gh secret set DEPLOY_HOST --body "203.0.113.10"
   gh secret set DEPLOY_USER --body "deploy"
   gh secret set DEPLOY_SSH_KEY < pairprep_deploy
   gh secret set DEPLOY_KNOWN_HOSTS --body "$(ssh-keyscan -H 203.0.113.10)"
   gh secret set DOMAIN --body "pairprep.example.com"
   gh secret set ACME_EMAIL --body "you@example.com"
   gh secret set POSTGRES_PASSWORD --body "$(openssl rand -hex 24)"
   gh secret set TOKEN_SECRET --body "$(openssl rand -base64 32)"
   ```

   (`POSTGRES_PASSWORD` uses hex so it never contains `/`, `+`, or `=` characters
   that would need percent-encoding inside `DATABASE_URL`.)

4. **Deploy:** push to `main`, or re-run the latest CI run. The `deploy` job:
   - copies `docker-compose.prod.yml`, `Caddyfile` and the scripts to `/opt/pairprep`;
   - writes `/opt/pairprep/.env` from the secrets and optional repository variables
     (`RUN_CONCURRENCY`, `RUN_QUEUE_MAX`, `SUBMISSION_CASE_CONCURRENCY`, `RUN_WORKER`,
     `ROOMS_PER_MINUTE`, `ROOM_RETENTION_DAYS`, `MAX_ROOM_BYTES`, `MAX_ROOM_CONNECTIONS`,
     `TRUST_PROXY`, `BACKUP_KEEP_DAYS`, `BACKUP_INTERVAL_SECONDS`),
     mode 600, never committed (note: hand edits to `/opt/pairprep/.env` are
     overwritten on the next CI deploy — set tuning knobs as GitHub Actions
     variables instead);
   - pulls the images for the commit, runs database migrations while the old version
     keeps running, and then restarts the stack. If the pull, the Caddyfile check or a
     migration fails, the job fails and the old version stays up;
   - installs Piston's language runtimes on the first deploy. Piston joins the
     outbound network only for that install and is otherwise cut off;
   - checks `https://$DOMAIN/api/health` and `https://$DOMAIN/ws/health`.

5. **Turn on uptime checks:** `gh variable set SITE_URL --body "https://pairprep.example.com"`,
   and uncomment the `schedule:` trigger in `.github/workflows/uptime.yml`
   (paused by default until a server is live). The `Uptime` workflow then checks
   the site every 15 minutes and opens a "Site is down" issue (closed
   automatically on recovery). For alerts faster than GitHub's cron, also point
   an external monitor such as UptimeRobot at `/api/health`.

Until `DEPLOY_HOST` is set, the deploy job skips itself and CI stays green.

## Operating

All commands run in `/opt/pairprep` as `deploy`:

```bash
docker compose -f docker-compose.prod.yml ps            # status
docker compose -f docker-compose.prod.yml logs -f api   # logs (rotated, 5 × 10 MB per service)
IMAGE_TAG=<sha> ./deploy.sh                             # roll back or forward to a commit
```

**Versions.** `deploy.sh` deploys `IMAGE_TAG` if you set it as above, otherwise the
one in `.env`, otherwise `latest`. It does not change `.env`, so after a rollback set
`IMAGE_TAG` there too; otherwise a plain `docker compose up -d` returns to the version
in `.env`. The server keeps the three newest releases and the one last replaced.
Older PairPrep images are removed after each deploy.

**When a migration fails.** The old version keeps running, but Prisma refuses to
migrate again (error `P3009`), which blocks every later deploy, including a rollback.
Find the migration's name in the deploy output. Postgres undoes a failed migration as
a whole, unless it manages its own transactions or uses statements such as
`CREATE INDEX CONCURRENTLY`; in that case undo its changes by hand first. Then mark
it as rolled back:

```bash
docker compose -f docker-compose.prod.yml run --rm --no-deps migrate \
  node migrate/node_modules/prisma/build/index.js migrate resolve \
  --rolled-back <migration-name> --schema migrate/prisma/schema.prisma
```

Now deploy a fixed version, or an earlier one with `IMAGE_TAG=<sha> ./deploy.sh`.

**Health checks.** `GET /api/health` reports Postgres, Redis and Piston.
`GET /ws/health` reports the realtime server's rooms and connections. Images
also define Docker `HEALTHCHECK`s, and every service restarts unless stopped.

**Backups.** The `backup` service writes a compressed `pg_dump` to
`/opt/pairprep/backups/` every 24 hours and keeps 14 days (`BACKUP_KEEP_DAYS`).
After a failed backup it tries again in 5 minutes. Both backup settings must be whole
numbers above 0; otherwise `backup` stops with an error in its log and makes no backups.
Copy them off the server too, for example with a nightly
`rclone copy /opt/pairprep/backups remote:pairprep-backups`.

Restore a backup:

```bash
docker compose -f docker-compose.prod.yml stop api realtime
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_restore --clean --if-exists -U pairprep -d pairprep < backups/pairprep-<timestamp>.dump
docker compose -f docker-compose.prod.yml start api realtime
```

**More realtime instances.** Add `realtime-2` to the compose file (same settings
as `realtime`) and list both upstreams in the Caddyfile's `/ws/*` block. Caddy
hashes on the room, and instances relay through Redis (see
[LOAD_TEST.md](./LOAD_TEST.md)).

## Releasing a version

Every push to `main` that passes CI publishes `latest` and a tag with the commit SHA. To publish a
numbered version, set it in the `package.json` files, describe it in
[CHANGELOG.md](../CHANGELOG.md), merge, and tag the merge commit:

```bash
git tag v0.2.0 && git push origin v0.2.0   # publishes the images as 0.2.0
```

Images are tagged only after all of them have built for both architectures.
Tags ending in `-amd64` and `-arm64` are the parts each image is assembled from.

## Manual deploy (without CI)

```bash
scp infra/docker-compose.prod.yml infra/Caddyfile infra/deploy/*.sh infra/piston/install-packages.mjs deploy@server:/opt/pairprep/
scp -r infra/backup deploy@server:/opt/pairprep/
# on the server: create /opt/pairprep/.env from infra/.env.production.example, then
cd /opt/pairprep && ./deploy.sh
```
