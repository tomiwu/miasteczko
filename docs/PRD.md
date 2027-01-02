# Miasteczko: product requirements

Date: 1 January 2027. Phase 2: product plan.
The owner can change a decision later.
No second approval is necessary.

## Goal

Make a calm 3D game for children.
The player makes a character and explores a small town.
The player can change the appearance of the character.
There is no time limit for a visit.
There is no game over.

The first playable release is the minimum viable product (MVP).
The player must be able to complete this path without help:

1. Open the title screen. Make a character in the rotating preview.
2. Walk from the market square to the hair salon.
3. Change the hair in the mirror. Leave the salon.
4. Try on an outfit in the shop. Buy it. Return to the square.
5. Reload the game. Check the character, purchases and coin balance.

## Decisions (veto allowed)

- The public repo does not name the real town or the player's age (owner, 2027-01-01).

- Town view before the rest of the creator (owner, 2027-01-01).
- Art issues are implemented by Astra (gpt-6.3-astra-high) (owner, 2027-01-01).

- Early GitHub Pages preview from the first merge (owner, 2027-01-01).

### Game

- **Q1. Device and input.** Use desktop Chrome. Click a point to walk to it.
  The arrow keys also move the character. Add touch controls later.
- **Q2. Reading.** Show an icon first. Use very short Polish text for the player.
  Use one action per control. Add Polish text-to-speech later.
- **Q3. Art.** Use cute chibi anime characters. Make low-poly 3D models in Three.js.
  Use toon (cel) shading and soft pastel colors.
  Use the large eyes and head proportions in the character images.
- **Q4. Camera and doors.** Keep the third-person camera behind the character.
  Walk into a door to enter a building. Exit just outside the same door.
  Prevent immediate entry after an exit.
- **Q5. Character creator.** Choose a name, 4 skin tones, 6 hair styles,
  8 hair colors, 3 eye options and 4 start outfits.
  Show each choice in a large 3D preview.
  Use invented names from a short list instead of free text.
  This prevents entry of personal data.
  Change hair and nails in the salons. Change clothes in the shop.
- **Q6. Activities.** Give each place one simple activity.
  Use the rules in the table below. Allow a free retry or exit at any time.
  Never remove a purchase, a belt or a reward after a mistake.
- **Q7. Order.** Make the creator first. Then add the town walk, hair salon and clothes shop.
  After the MVP, add the nail salon, pool, karate and cinema in that order.
  Reserve space for Home on the town map during the MVP.
  Start Home only after the town map and the full MVP path are complete.
- **Q8. Coins.** Earn coins in the pool and at karate.
  Spend coins in the salons and the clothes shop.
  After the MVP, the player can also buy furniture at home.
  Show the price before confirmation. Never allow a negative balance.
- **Q9. Town.** The town has no real name. The title stays "Miasteczko". Use invented shop names.
  Show the market square, church, river, castle in the park and thermal pools.
- **Q10. Home.** Owner decision: 1 January 2027 at 19:11 Europe/Warsaw.
  The player can choose a free house in town.
  As an alternative, she can build a simple house on an empty plot.
  She selects ready-made walls, a roof, a door and windows.
  She chooses the colors.
  She can enter her home.
  She can buy furniture with coins to decorate the room.
  Save her home in localStorage.

| Place | Activity | Result |
| --- | --- | --- |
| Hair salon | Try a hair style and color in a mirror. | Confirm the new hair or keep the old hair. |
| Clothes shop | Try on an outfit. | Buy it once. Wear it again for free. |
| Nail salon | Paint each nail. Add stickers. | Save each nail separately in the design. |
| Swimming pool | Swim to rings or stars. | Collect a set to earn coins. |
| Karate | Tap in time with a visible cue. | Show a move. Earn coins and belts from white to black. |
| Cinema | Select a film poster. | Watch a short original cartoon. Replay it or leave. |
| Home | Choose a house or build one on a plot. Decorate the room. | Keep the house, furniture and room layout after each visit. |

**Real geography.** The owner made this decision on 1 January 2027 at 19:06 Europe/Warsaw.
Wait for `docs/concept/town-layout.md` on `main` before you place landmarks or home sites.
Test movement on a neutral surface in the meantime.
Keep the cute toon style. Real geography takes priority over the concept images.
Do not guess positions, distances or crossings.

- Put the old town on the northeast bank of the river.
  Put the church northwest of the market square.
  Put the separate white bell tower between the church and the market square.
  Keep the center of the market square free of buildings.
- Put the castle, its park and the thermal park on the southwest bank.
  Put the thermal park southeast of the castle.
  The pedestrian bridge and the road bridge cross the river.
  The wooden bridge leads to the castle entrance.
- Reserve existing town houses and empty building plots on residential streets.
  Use gaps that look natural in the town layout.
  Do not remove buildings or move landmarks to make space.
  Keep sites clear of public squares, parks, water, paths and bridge entrances.
  Give each site a stable ID and a clear route from the street to the door.
  During the MVP, show ordinary houses and empty plots without Home controls.

### Home after the MVP

1. Show different icons for a free house and a plot.
   Use short Polish labels, for example, `Dom` and `Działka`.
2. Show a preview at the selected site.
   On a plot, show each part and color change on the house.
   Keep the house inside the plot.
3. Ask the player to confirm one home.
   If she cancels, do not change the map or the save.
4. Let the player walk through the front door.
   Use the same door for the return to the street.
5. Show furniture with prices inside the room.
   Let the player put each item she owns in a free place.
   Keep the exit clear.

### Default game rules

- **Initial balance:** Give 30 coins once per new character.
  The pool and karate are not in the MVP. A zero balance would prevent purchases.
  The selected hair style and all four start outfits are free.
  Each of the other five hair styles costs 2 coins once. Hair colors are free.
  Each of four extra shop outfits costs 4 coins once.
  The full MVP costs 10 + 16 = 26 coins. This leaves 4 coins.
- **Later prices:** Give free nail colors. Charge 2 coins once per sticker set.
  Give 2 coins for each set of five pool items or five correct karate moves.
  Keep progress after a missed cue. Allow repeat rewards for new sets.
  Do not pay twice for the same set. The cinema is free.
- **Home prices:** The house, plot, parts and colors are free.
  Charge 2 coins once for each furniture item.
  Let the player move an item she owns for free.
- **Sound:** Start calm music only after the first input.
  Always show a mute button. Keep all cues visible without sound.
- **Save:** Use one automatic save in browser localStorage.
  Use a game-specific key and a version field. Save confirmed changes and rewards.
  Save the home site ID, house parts, colors, furniture and item positions with the balance.
  If an older save has no home, let the player choose one.
  Keep all previous progress.
  Restore the character at the square. Keep the mute setting.
  Do not overwrite an unreadable save without confirmation.
  Warn the player if storage is not available. Allow play in memory.
  A different browser or cleared site storage cannot restore the save.
- **Safety:** No account, chat, ads, external links or real money.
  Do not collect data. Do not send saves, names, analytics or error reports.
  Do not use real personal names or photos.
  Use original assets by default. Check the licence of each external asset.
  Never commit files from `ref/`.

### Project setup

- **PS1. Repository:** `tomiwu/miasteczko`.
- **PS2. Visibility:** public. Licence: MIT. Use `GATE=github`.
  GitHub Actions runs the checks. Branch protection on `main` enforces them.
  Protection is planned. It is not part of the initial documentation push.
- **PS3. Access:** Use one fine-grained personal access token (PAT) for this repository only.
  Give read and write access to Contents, Issues, Pull requests, Workflows,
  Administration and Actions. The owner uses a masked field.
  Store the PAT only in the ignored file `.sandcastle/.env`.
  Clear the inherited `GH_TOKEN` before you load the project PAT.
- **PS4. Other secrets:** Use the existing Claude Code token and one Cursor API key.
  Use masked fields for all secrets. Start stored secret names with `MIASTECZKO_`.
  Map the names to tool variables only when necessary.
  Keep the loop webhook URL and key in a separate ignored file on the host.
  Never put them in `.sandcastle/.env`. Sandcastle copies that file into the agent container.
  Keep secrets out of the site, job output and issue text.
- **PS5. Stack:** Use strict TypeScript. Compile it to JavaScript.
  Use Three.js, Vite, Vitest and Playwright. Serve static files on GitHub Pages.
  Use Node.js 26.15.1 LTS for development and CI.
  The host has 24.22.1. Use a project runtime. Do not change the host default.
- **Compiler compatibility:** Use TypeScript 6.0.3 instead of 7.1.2.
  `typescript-eslint` 8.79.0 requires TypeScript `>=4.8.4 <6.1.0`.
  Version 6.0.3 is the newest compatible release. `crap-ts` 3.0.0 supports it.
  Do not disable the version check. See `docs/adr/0001-stack.md` for all versions.
- **PS6. Required CI jobs:** Define all seven jobs in the first code issue.
  Use the names below. Require the final CI job `gate` on `main`.
  The job `gate` passes only when every CI job succeeds.
  Do not skip a step if a tool, input or test is missing.

| Job | Required result |
| --- | --- |
| `format` | Prettier finds no format errors. |
| `lint` | ESLint checks TypeScript with no errors. |
| `typecheck` | `tsc` passes in strict mode. |
| `test` | Vitest passes. Istanbul writes `coverage/coverage-final.json`. |
| `crap` | `crap-ts` 3.0.0 checks cyclomatic complexity and coverage. Every function scores below 6. |
| `build` | Vite builds the static release for the oldest supported Chrome version. |
| `e2e` | Playwright loads that build. It verifies a visible 3D scene and the player path. |

### Local loop and merge policy

- **Model rule, 1 January 2027:** This rule replaces the general fallback order.
  Run Sandcastle on this computer only. Do not use cloud agents.
  Use Claude Code first. On a usage limit, continue with the local Cursor CLI (`agent`).
  Use `claude-opus-5-6-high` or `gpt-6.3-astra-high`.
  Return to Claude Code after the reset.
  Use a different LLM for the review. A different CLI alone is not sufficient.
  Never use Composer 2.5. Do not use `-fast` variants unless latency matters.
- **Selection:** Set `LOOP_WORKERS=1`. Select the highest priority ready `Sandcastle` issue.
  For equal priorities, select the lowest issue number.
  Read one `Blocked by #N` line per dependency.
  Refresh the labels after each merge. Resume an open pull request before you start a duplicate.
  Use one branch and one pull request per issue.
- **Protection:** Wait for the fine-grained PAT and all seven CI jobs.
  Then require pull requests and the final CI job `gate` on `main`.
  Disable force pushes and direct pushes. Never use an admin override or a bypass.
- **Merge:** Check the required jobs on the exact pull request head SHA.
  Only `success` passes for a job that ran. A skipped job is allowed.
  A missing job is not a skipped job. Do not merge on pending, cancelled or failed checks.
  Squash-merge with `--match-head-commit` and the checked SHA.
  If the head changes, check it again.
- **Preparation:** Add `CLAUDE.md` and `scripts/precommit.sh` in the first code issue.
  Keep only instructions that checks cannot enforce in `CLAUDE.md`.
  Run the script before each code commit. Include format, lint, typecheck, build,
  tests, coverage, CRAP and the browser tests.
- **Shift left:** Fix each agent error. Add the earliest check for that class of error.
  Put it in `scripts/precommit.sh` and the required gate.
  Show a failure without the fix. Show a pass with the fix.
  Record both results in the pull request.

## Lowest target device and resource budget

Use a desktop with two CPU cores, 4 GB of RAM and integrated WebGL 2 graphics.
Use a mouse and a keyboard. Test at 1280 × 720 CSS pixels.
Use Chrome 156.0.8078.47 as the oldest supported browser for the first release.
This version is available on the host. Set the Vite target to `chrome156`.
These are design targets, not measured results.

- Keep the median frame rate at or above 30 frames per second during a 60-second town walk.
  Measure on the target device after the scene loads.
  Reduce shadows or pixel density before you remove visible controls.
- Keep the initial compressed transfer at or below 10 MB.
  Keep the complete static site at or below 50 MB.
  Keep one save at or below 64 KiB.
- Make each primary control at least 48 × 48 CSS pixels.
  Use a symbol or shape as well as color to show a selection.

## Test decisions

Set these rules before issue creation.

1. Use Vitest for pure logic. Supply a fixed clock and repeatable input.
   Use in-memory fakes for external services. Never call a paid API in CI.
   Use invented test data. Use valid checksums when a format requires them.
2. Include all production TypeScript functions in coverage and CRAP checks.
   Include files that no test imports. Test browser interfaces with fakes when necessary.
   Require at least 90% line coverage and 85% branch coverage for game logic.
   Check the full coverage file in the separate `crap` job.
3. The `crap-ts` maximum is inclusive. Compare the unrounded score with 6.
   Reject scores greater than or equal to 6.
   Test a value just below 6, exactly 6 and a value above 6.
   Fail on missing or incomplete coverage.
4. Test every creator option and the first save.
   Test reload, corrupt data, storage denial and an older save.
   Test free previews, cancel, exact funds, insufficient funds and repeated confirmation.
   Verify that each reward and each purchase applies once.
5. Check movement with the mouse and the arrow keys.
   Check solid walls, river banks, valid crossings and door exits.
   Compare the map with the layout file. Compare style with the concept images.
   Check the route to each reserved site.
   After the MVP, test each Home choice in a separate save.
   Cancel a preview. Confirm a home. Enter it. Buy and move furniture.
   Reload at the square. Visit the same home again.
   Check the house, room layout, clear exit and coin balance.
6. Use Playwright on the release artifact under `/miasteczko/`.
   Run the full suite on the oldest supported Chrome version.
   Check rendered pixels, not only a canvas element.
   Fail on page errors, missing assets or requests outside the game.
   Capture screenshots with invented data. Check the MVP path and each later activity.
7. Remove secrets before you write or show loop logs, log extracts or crash reports.
   Test this with a fixed fake token. The test must fail if the sample output contains it.
   Test issue selection, model changes, reset times and merge decisions with fakes.
8. After deployment, open the real Pages site in a fresh browser profile.
   Verify the deployed revision, scene, input, save and changed feature.
   Record the revision and result. A merge alone does not complete a feature.
   Check earlier features on the first deployment.

## Limits

- GitHub Pages serves static files only. The site limit is 1 GB.
  The soft bandwidth limit is 100 GB per month.
- Browser localStorage holds about 5 MB per origin. Other paths can share that space.
- The loop has no web search. Put exact versions in each code issue.
- GitHub cron uses UTC. Convert local times before you set a schedule.
- The host has about 28 GB free on a 125 GB disk.
  Check free space before an image build. Keep one worker.
