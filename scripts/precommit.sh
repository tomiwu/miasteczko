#!/usr/bin/env bash
set -euo pipefail

node scripts/check-anonymity.mjs
npm run format:check
npm run lint
npm run typecheck
npm test
npm run crap
npm run build
npm run test:e2e:slow
if [ -x .sandcastle/node_modules/.bin/tsx ]; then
  .sandcastle/node_modules/.bin/tsx .sandcastle/loop-policy-test.mts
fi
