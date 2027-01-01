# ADR 0001: Browser game stack

Date: 1 January 2027. Status: accepted.

## Context

The game needs a 3D preview and a town scene in desktop Chrome.
GitHub Pages can serve only static files.
The game must work without an account or a game server.
The local loop has no web search.

## Decision

Use strict TypeScript for game logic and browser interfaces.
Use `tsc` for type checks. Use Vite to build JavaScript for Chrome 156.
Use Three.js for WebGL 2 graphics.
Keep game rules separate from the renderer and the browser.
Save confirmed state in localStorage.

Use the following versions in the first implementation.
Pin direct dependencies. Commit the lockfile. Use `npm ci` for repeatable installs.

| Use | Version |
| --- | --- |
| Project runtime | Node.js 26.15.1 LTS, `@types/node` 26.6.12 |
| Oldest browser | Desktop Chrome 156.0.8078.47 |
| Compiler and build | `typescript` 6.0.3, `vite` 8.4.6 |
| Graphics | `three` 0.188.0, `@types/three` 0.188.0 |
| Format | `prettier` 3.10.3 |
| Lint | `eslint` 10.17.0, `@eslint/js` 10.0.1, `typescript-eslint` 8.79.0 |
| Lint support | `eslint-config-prettier` 10.3.0, `globals` 17.15.1 |
| Unit tests | `vitest` 5.1.2, `@vitest/coverage-istanbul` 5.1.2, `jsdom` 31.3.0 |
| Risk check | `crap-ts` 3.0.0 (MIT) |
| Browser tests | `@playwright/test` 1.66.1 |
| Local loop | `@ai-hero/sandcastle` 0.21.0, `tsx` 4.23.18 |
| CI setup | `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0 |
| CI artifacts | `actions/upload-artifact` v7.0.2, `actions/download-artifact` v8.0.2 |
| Pages | `actions/configure-pages` v6.0.0, `actions/upload-pages-artifact` v5.0.1, `actions/deploy-pages` v5.0.1 |

## Options and reasons

- TypeScript 7.1.2 is newer. However, `typescript-eslint` 8.79.0 supports only
  `>=4.8.4 <6.1.0`. Use 6.0.3. It is the newest supported version.
  `crap-ts` 3.0.0 supports `>=5.9 <7` and `>=7.1 <8`.
  Check both tools again before a compiler upgrade.
- Use Istanbul instead of the V8 coverage provider.
  It writes the Istanbul JSON that `crap-ts` reads.
  Use the same coverage artifact for the test report and the risk check.
  The tool accepts its maximum value. Add a strict check on the raw score.
  A score of 6 must fail.
- Use pure TypeScript for paths and doors.
  A separate physics engine is not necessary for these rules.
  Test the rules without a graphics device.
  Use Playwright to test real rendering in the release build.

## Consequences

Set the Vite base path to `/miasteczko/`.
Use local assets. Do not include development tools in the site.
The browser keeps the save on one origin.
The game cannot recover a save after the player clears site storage.
See the [test decisions](../PRD.md#test-decisions) for release checks.
