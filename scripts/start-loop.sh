#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NAME="miasteczko"
STATE="/workspace/${NAME}-state"
PIDFILE="$STATE/${NAME}-loop.pid"
LOCKFILE="$STATE/${NAME}-loop.lock"
STATUS_FILE="$STATE/${NAME}-loop.status.json"
LOG="$STATE/${NAME}-loop.log"
WEBHOOK_ENV="${WEBHOOK_ENV:-$STATE/loop-webhook.env}"
IMAGE="${SANDCASTLE_IMAGE:-localhost/sandcastle:miasteczko}"

MODE="start"
if [ "${1:-}" = "--preflight" ]; then
  MODE="preflight"
elif [ "${1:-}" = "--stop" ]; then
  MODE="stop"
fi

mkdir -p "$STATE"
cd "$DIR"

# Stop mode: kill the whole process tree and exit.
if [ "$MODE" = "stop" ]; then
  if [ -f "$PIDFILE" ]; then
    OLD_PID="$(cat "$PIDFILE" 2>/dev/null || true)"
    if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
      kill -TERM -- -"$OLD_PID" 2>/dev/null || kill -TERM "$OLD_PID" 2>/dev/null || true
      sleep 2
      kill -KILL -- -"$OLD_PID" 2>/dev/null || kill -KILL "$OLD_PID" 2>/dev/null || true
    fi
    rm -f "$PIDFILE"
  fi
  pkill -f "$DIR/.sandcastle/main.mts" 2>/dev/null || true
  echo "Stopped miasteczko loop."
  exit 0
fi

# Always clear inherited GH_TOKEN first, then load from gitignored .sandcastle/.env.
unset GH_TOKEN
if [ ! -f "$DIR/.sandcastle/.env" ]; then
  echo "Missing $DIR/.sandcastle/.env" >&2
  exit 1
fi
set -a
# shellcheck disable=SC1091
source "$DIR/.sandcastle/.env"
set +a

if [ -f "$WEBHOOK_ENV" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$WEBHOOK_ENV"
  set +a
else
  echo "warning: $WEBHOOK_ENV is missing; loop webhook POSTs will be skipped." >&2
fi

[ -n "${GH_TOKEN:-}" ] || { echo "GH_TOKEN is missing in .sandcastle/.env" >&2; exit 1; }
[ -n "${CLAUDE_CODE_OAUTH_TOKEN:-}" ] || { echo "CLAUDE_CODE_OAUTH_TOKEN is missing in .sandcastle/.env" >&2; exit 1; }

export LOOP_WORKERS="${LOOP_WORKERS:-1}"
if [ "$LOOP_WORKERS" != "1" ]; then
  echo "LOOP_WORKERS must be 1 unless a dated owner policy allows more." >&2
  exit 1
fi

# Load project-private Podman environment.
# shellcheck disable=SC1091
source "$DIR/scripts/podman-env.sh"

# Check dependencies, image, and Podman smoke test.
[ -x "$DIR/.sandcastle/node_modules/.bin/tsx" ] || (cd "$DIR/.sandcastle" && npm ci --no-audit --no-fund)

if ! podman image exists "$IMAGE"; then
  echo "Image $IMAGE not found in project-private Podman store. Run scripts/build-image.sh first." >&2
  exit 1
fi

if ! podman run --rm --userns=keep-id --entrypoint "" "$IMAGE" node -v >/dev/null 2>&1; then
  echo "Podman smoke test failed for $IMAGE." >&2
  exit 1
fi

# Verify GitHub repository access, admin permission, and workflow access without printing secrets.
ADMIN_PERM="$(gh api repos/tomiwu/miasteczko --jq '.permissions.admin' 2>/dev/null || echo false)"
if [ "$ADMIN_PERM" != "true" ]; then
  echo "PAT check failed: admin permission is not true for tomiwu/miasteczko." >&2
  exit 1
fi
gh api repos/tomiwu/miasteczko/actions/workflows --jq '.total_count' >/dev/null

if [ "$MODE" = "preflight" ]; then
  echo "Preflight passed: image=$IMAGE workers=$LOOP_WORKERS state=$STATE"
  exit 0
fi

# Single-instance guard: flock + pidfile + pgrep.
exec 9>"$LOCKFILE"
if ! flock -n 9; then
  echo "Another miasteczko loop start is already in progress." >&2
  exit 1
fi

if [ -f "$PIDFILE" ]; then
  EXISTING_PID="$(cat "$PIDFILE" 2>/dev/null || true)"
  if [ -n "$EXISTING_PID" ] && kill -0 "$EXISTING_PID" 2>/dev/null; then
    echo "Loop is already running (pid $EXISTING_PID)."
    exit 0
  fi
fi

if pgrep -f "$DIR/.sandcastle/main.mts" >/dev/null 2>&1; then
  echo "Loop process already running (pgrep match)."
  exit 0
fi

export PROJECT="$NAME"
export STATUS_FILE="$STATUS_FILE"
export SANDCASTLE_IMAGE="$IMAGE"
export AUTO_MERGE="${AUTO_MERGE:-1}"
export IDLE_POLL_MINUTES="${IDLE_POLL_MINUTES:-5}"
export MAX_ITERATIONS="${MAX_ITERATIONS:-40}"
export AGENT_PRIMARY="${AGENT_PRIMARY:-claude}"
export CURSOR_FALLBACK="${CURSOR_FALLBACK:-1}"
export CURSOR_MODELS="${CURSOR_MODELS:-claude-opus-5-6-high,gpt-6.3-astra-high}"
export CURSOR_REVIEW_MODEL="${CURSOR_REVIEW_MODEL:-gpt-6.3-astra-high}"

git config --local user.name "Miasteczko bot"
git config --local user.email "noreply@users.noreply.github.com"
git config --local credential.helper '!f() { echo username=x-access-token; echo "password=$GH_TOKEN"; }; f'

NOW_ISO="$(date -Is)"
cat <<JSON > "$STATUS_FILE"
{
  "phase": "starting",
  "issue": null,
  "startedAt": "$NOW_ISO",
  "lastOutputAt": "$NOW_ISO",
  "last_progress_at": "$NOW_ISO"
}
JSON

echo "=== start $NOW_ISO ===" >> "$LOG"
setsid nohup bash -c "cd '$DIR' && exec '$DIR/.sandcastle/node_modules/.bin/tsx' .sandcastle/main.mts" >> "$LOG" 2>&1 9>&- &
NEW_PID=$!
echo "$NEW_PID" > "$PIDFILE"

sleep 5
if ! kill -0 "$NEW_PID" 2>/dev/null; then
  echo "Loop process died immediately; see $LOG" >&2
  tail -n 40 "$LOG" >&2 || true
  exit 1
fi

echo "started: pid $NEW_PID log $LOG status $STATUS_FILE image $IMAGE"
