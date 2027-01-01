#!/usr/bin/env bash
# Source this file. Project-private Podman environment for miasteczko only.
_repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
_state="/workspace/miasteczko-state"
_podman="/workspace/miasteczko-podman"

export XDG_RUNTIME_DIR="${_state}/xdg-runtime"
mkdir -p "$XDG_RUNTIME_DIR/libpod/tmp" && chmod 700 "$XDG_RUNTIME_DIR"
mkdir -p "$_podman/config" "$_podman/tmp" "$_podman/worktrees" "$_podman/containers/storage"

install -m 644 "$_repo/.sandcastle/podman-storage.conf" "$_podman/config/storage.conf"
install -m 644 "$_repo/.sandcastle/containers.conf" "$_podman/config/containers.conf"

export CONTAINERS_STORAGE_CONF="$_podman/config/storage.conf"
export CONTAINERS_CONF="$_podman/config/containers.conf"
export TMPDIR="$_podman/tmp"

# Preflight: refuse a desktop-session XDG path
case "$XDG_RUNTIME_DIR" in
  /run/user/*)
    echo "XDG_RUNTIME_DIR points at a desktop session: $XDG_RUNTIME_DIR" >&2
    exit 1
    ;;
esac

unset DBUS_SESSION_BUS_ADDRESS _repo _state _podman
