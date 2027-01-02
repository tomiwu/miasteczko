#!/usr/bin/env bash
# Runs the browser tests on two CPUs with two workers. A CI runner is slow and
# busy like this. The game draws few frames, and tests that wait for a short
# time fail here. A fast computer hides these errors.
set -euo pipefail

# Use a free port for each run. An old server from an aborted run can keep port
# 4173. Then a fixed port fails the run, or serves an old build.
E2E_PORT="$(node -e 'const s=require("node:net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
export E2E_PORT

if command -v taskset >/dev/null 2>&1; then
  exec taskset -c 0,1 npx playwright test --workers 2 "$@"
fi
echo "taskset is not available. Running without a CPU limit." >&2
exec npx playwright test --workers 2 "$@"
