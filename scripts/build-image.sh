#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$DIR/scripts/podman-env.sh"

IMAGE="${SANDCASTLE_IMAGE:-localhost/sandcastle:miasteczko}"
MIN_FREE_KB="${MIN_FREE_KB:-5242880}" # 5 GiB

FREE_KB="$(df -Pk /workspace | awk 'NR==2 {print $4}')"
if [ "$FREE_KB" -lt "$MIN_FREE_KB" ]; then
  echo "Not enough free disk on /workspace: ${FREE_KB} KiB < ${MIN_FREE_KB} KiB" >&2
  exit 1
fi

echo "Free disk on /workspace: $((FREE_KB / 1024)) MiB. Building $IMAGE..."
podman build \
  --build-arg "AGENT_UID=$(id -u)" \
  --build-arg "AGENT_GID=$(id -g)" \
  -t "$IMAGE" \
  -f "$DIR/.sandcastle/Containerfile" \
  "$DIR/.sandcastle"

echo "Built $IMAGE successfully."
