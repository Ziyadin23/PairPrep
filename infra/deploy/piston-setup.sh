#!/usr/bin/env bash
# Installs Piston's language runtimes if any are missing. Piston normally has
# no network at all (internal `sandbox` network), so it is connected to the
# default network only for the duration of the install.
set -euo pipefail
cd "$(dirname "$0")"
compose() { docker compose -f docker-compose.prod.yml "$@"; }

piston=$(compose ps -q piston)
if [ -z "$piston" ]; then
  echo "Piston is not running" >&2
  exit 1
fi
# The compose file names the project `pairprep` unless COMPOSE_PROJECT_NAME overrides it.
network="${COMPOSE_PROJECT_NAME:-pairprep}_default"

go_offline() {
  docker network disconnect --force "$network" "$piston" >/dev/null 2>&1 || true
  case "$(docker inspect --format '{{json .NetworkSettings.Networks}}' "$piston")" in
    *"\"$network\""*)
      echo "Piston still has network access. Run: docker network disconnect --force $network $piston" >&2
      return 1
      ;;
  esac
}
# However this script ends, Piston goes offline. Once now as well, in case an earlier
# install was killed or the server restarted during one.
trap 'go_offline || exit 1' EXIT
go_offline

missing=$(compose exec -T api node -e \
  "fetch('http://piston:2000/api/v2/runtimes').then(r => r.json()).then(list => { const have = new Set(list.map(r => r.runtime || r.language)); const need = ['node', 'python', 'java', 'gcc', 'go'].filter(l => !have.has(l)); console.log(need.join(' ')); }).catch(() => console.log('all'))")
if [ -z "$missing" ]; then
  echo "==> All required Piston runtimes present"
  exit 0
fi

echo "==> Installing missing Piston runtimes ($missing) with temporary network access"
docker network connect "$network" "$piston"
compose exec -T api node --input-type=module - http://piston:2000 < install-packages.mjs
