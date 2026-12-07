#!/usr/bin/env bash
# Installs Piston's language runtimes if any are missing. Piston normally has
# no network at all (internal `sandbox` network), so it is connected to the
# default network only for the duration of the install.
set -euo pipefail
cd "$(dirname "$0")"
compose() { docker compose -f docker-compose.prod.yml "$@"; }

count=$(compose exec -T api node -e \
  "fetch('http://piston:2000/api/v2/runtimes').then(r => r.json()).then(r => console.log(r.length)).catch(() => console.log(0))")
if [ "${count:-0}" -ge 5 ]; then
  echo "==> Piston runtimes present ($count)"
  exit 0
fi

echo "==> Installing Piston runtimes (temporary network access for Piston)"
piston=$(compose ps -q piston)
# The compose file names the project `pairprep` unless COMPOSE_PROJECT_NAME overrides it.
network="${COMPOSE_PROJECT_NAME:-pairprep}_default"
docker network connect "$network" "$piston"
trap 'docker network disconnect "$network" "$piston" >/dev/null 2>&1 || true' EXIT
compose exec -T api node --input-type=module - http://piston:2000 < install-packages.mjs
