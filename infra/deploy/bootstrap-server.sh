#!/usr/bin/env bash
# One-time server setup for Ubuntu 22.04/24.04 (or Debian 12). Run as root:
#   curl -fsSL https://raw.githubusercontent.com/Ziyadin23/PairPrep/main/infra/deploy/bootstrap-server.sh | bash -s -- "<deploy public key>"
# Installs Docker, opens ports 22/80/443, creates a `deploy` user that the CI
# deploy job logs in as, and prepares /opt/pairprep.
set -euo pipefail

DEPLOY_KEY="${1:?usage: bootstrap-server.sh \"ssh-ed25519 AAAA... deploy\"}"

if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

# Piston's sandbox needs cgroup v2 (the default on current Ubuntu and Debian).
if [ ! -e /sys/fs/cgroup/cgroup.subtree_control ]; then
  echo "This host does not use cgroup v2; Piston will not start." >&2
  exit 1
fi

id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
grep -qxF "$DEPLOY_KEY" /home/deploy/.ssh/authorized_keys 2>/dev/null ||
  echo "$DEPLOY_KEY" >> /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys

install -d -o deploy -g deploy /opt/pairprep

if command -v ufw >/dev/null; then
  ufw allow OpenSSH
  ufw allow 80/tcp
  ufw allow 443/tcp
  ufw allow 443/udp
  ufw --force enable
fi

echo "Server ready. Point your domain's A record at this server, then run the deploy job."
