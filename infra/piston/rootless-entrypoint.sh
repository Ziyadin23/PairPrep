#!/bin/bash
# Piston's entrypoint, minus the cpuset controller, for rootless Podman/Docker
# hosts where systemd does not delegate cpuset to users. Memory, CPU and
# process limits still apply. Production and CI use the stock entrypoint.
set -e
cd /sys/fs/cgroup
mkdir -p isolate
echo 1 > isolate/cgroup.procs
echo '+cpu +io +memory +pids' > cgroup.subtree_control
cd isolate
mkdir -p init
echo 1 > init/cgroup.procs
echo '+memory' > cgroup.subtree_control
echo "Initialized cgroup (rootless mode)"
chown -R piston:piston /piston
exec su -- piston -c 'ulimit -n 65536 && node /piston_api/src'
