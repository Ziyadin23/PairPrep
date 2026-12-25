#!/usr/bin/env bash
# Runs on the server, from the directory holding docker-compose.prod.yml and .env.
# Pulls the images, applies migrations while the old version keeps running, restarts
# what changed, makes sure Piston has its language runtimes, and checks health.
# Deploys $IMAGE_TAG if set, otherwise the tag in .env, otherwise `latest`.
set -euo pipefail
cd "$(dirname "$0")"

compose() { docker compose -f docker-compose.prod.yml "$@"; }
api_image() { compose config --images | grep '/pairprep-api:' | sort -u; }

[ -n "${IMAGE_TAG:-}" ] || unset IMAGE_TAG
# The compose file puts this on the caddy and backup services, so that `up` recreates
# them when a file they mount has changed.
CONFIG_HASH=$(cat Caddyfile backup/backup.sh | sha256sum | cut -c1-12)
export CONFIG_HASH

image=$(api_image)
tag=${image##*:}
registry=${image%/pairprep-api:*}
replaced=$(compose ps -aq web api realtime | xargs -r docker inspect --format '{{.Image}}' | tr '\n' ' ')

echo "==> Pulling images ($tag)"
compose pull --quiet

echo "==> Checking the Caddyfile"
if ! output=$(compose run --rm -T --no-deps caddy caddy validate --config /etc/caddy/Caddyfile 2>&1); then
  echo "$output" >&2
  echo "The Caddyfile is not valid. Nothing was changed." >&2
  exit 1
fi

echo "==> Applying database migrations"
mkdir -p backups
compose up -d --no-recreate --wait postgres
if ! compose run --rm -T --no-deps migrate; then
  echo "The migration failed, so $tag was not deployed. Containers that were running still are." >&2
  echo "See \"When a migration fails\" in docs/DEPLOY.md." >&2
  exit 1
fi

echo "==> Starting the stack"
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

# A release takes about 1 GB. Keep the three newest and the one just replaced, and remove
# older PairPrep images only. Without --force, Docker also refuses to remove one in use.
for app in web api realtime; do
  docker image ls --all --no-trunc --format '{{.ID}} {{.Repository}}:{{.Tag}}' "$registry/pairprep-$app" |
    awk -v replaced="$replaced" '
      !($1 in rank) { rank[$1] = ++n }
      rank[$1] > 3 && !index(replaced, $1) { print ($2 ~ /<none>$/ ? $1 : $2) }' |
    xargs -r docker image rm >/dev/null || true
done

echo "==> Deployed $tag"
default=$(unset IMAGE_TAG && api_image)
if [ "$default" != "$image" ]; then
  echo "Note: .env selects ${default##*:}. Set IMAGE_TAG=$tag there to stay on $tag when you run docker compose yourself."
fi
