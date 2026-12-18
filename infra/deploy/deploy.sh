#!/usr/bin/env bash
# Runs on the server, from the directory holding docker-compose.prod.yml and .env.
# Pulls the images for $IMAGE_TAG, applies migrations, restarts what changed,
# makes sure Piston has its language runtimes, and checks health.
set -euo pipefail
cd "$(dirname "$0")"

export IMAGE_TAG="${IMAGE_TAG:-latest}"
compose() { docker compose -f docker-compose.prod.yml "$@"; }

echo "==> Pulling images ($IMAGE_TAG)"
compose pull --quiet

echo "==> Starting the stack (migrations run first)"
mkdir -p backups
compose up -d --remove-orphans

echo "==> Waiting for the web, API and realtime servers"
for i in $(seq 1 40); do
  if compose exec -T api wget -qO- http://127.0.0.1:4000/health >/dev/null 2>&1 &&
     compose exec -T realtime wget -qO- http://127.0.0.1:1234/health >/dev/null 2>&1 &&
     compose exec -T web wget -qO- http://127.0.0.1:3000/ >/dev/null 2>&1; then
    break
  fi
  if [ "$i" -eq 40 ]; then
    echo "Services did not become healthy" >&2
    compose ps
    compose logs --tail 50 web api realtime migrate
    exit 1
  fi
  sleep 3
done

./piston-setup.sh

echo "==> Status"
compose ps --format 'table {{.Service}}\t{{.Status}}'
docker image prune -f >/dev/null
echo "==> Deployed $IMAGE_TAG"
