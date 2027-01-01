#!/usr/bin/env bash
set -euo pipefail

npm run format:check
npm run lint
npm run typecheck
npm test
npm run crap
npm run build
npm run test:e2e
if [ -x .sandcastle/node_modules/.bin/tsx ]; then
  .sandcastle/node_modules/.bin/tsx .sandcastle/loop-policy-test.mts
fi
