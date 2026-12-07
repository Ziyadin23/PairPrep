#!/usr/bin/env bash
# Installs the language runtimes PairPrep uses into a running Piston instance.
# (TypeScript runs on the Node runtime after the API strips its types.)
# Usage: infra/piston/install-packages.sh [piston-url] [language ...]
#   With languages given (for example: python node), installs only those.
# Installing needs outbound network access from the Piston container; running code does not.
set -euo pipefail

PISTON_URL="${1:-${PISTON_URL:-http://localhost:2000}}"
shift || true
ONLY=("$@")
PACKAGES=(
  "node 20.11.1"
  "python 3.12.0"
  "java 15.0.2"
  "gcc 10.2.0"
  "go 1.16.2"
)

for entry in "${PACKAGES[@]}"; do
  read -r language version <<<"$entry"
  if [[ ${#ONLY[@]} -gt 0 && ! " ${ONLY[*]} " =~ " $language " ]]; then continue; fi
  echo "Installing $language $version..."
  curl -fs -X POST "$PISTON_URL/api/v2/packages" \
    -H 'content-type: application/json' \
    -d "{\"language\":\"$language\",\"version\":\"$version\"}" >/dev/null || {
    # Already-installed packages return an error; check before failing.
    curl -fsS "$PISTON_URL/api/v2/runtimes" | grep -q "\"$language\"" || exit 1
  }
done

echo "Installed runtimes:"
curl -fsS "$PISTON_URL/api/v2/runtimes"
echo
