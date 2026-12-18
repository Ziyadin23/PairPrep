#!/bin/bash
# Piston's entrypoint, minus the cpuset controller, for rootless Podman/Docker
# hosts where systemd does not delegate cpuset to users. Memory, CPU and
# process limits still apply. Production and CI use the stock entrypoint.
set -e
cd /sys/fs/cgroup
mkdir -p isolate
echo 1 > isolate/cgroup.procs
for ctrl in cpu io memory pids; do
  echo "+$ctrl" > cgroup.subtree_control 2>/dev/null || true
done
cd isolate
mkdir -p init
echo 1 > init/cgroup.procs
for ctrl in memory pids cpu; do
  echo "+$ctrl" > cgroup.subtree_control 2>/dev/null || true
done
echo "Initialized cgroup (rootless mode)"
if [ "$(stat -c %U /piston/packages 2>/dev/null || true)" != "piston" ]; then
  chown -R piston:piston /piston
else
  chown piston:piston /piston /piston/packages
fi
exec su -- piston -c 'ulimit -n 65536 && node /piston_api/src'
