# Miasteczko: system overview

This document describes the planned game.
See the [product requirements](PRD.md), the [stack decision](adr/0001-stack.md)
and the [glossary](../GLOSSARY.md).

## Player path

1. Open the title screen in desktop Chrome.
2. Make a character in the 3D preview. Use an invented name.
3. Start on the market square in Uniejów.
4. Click a path or use the arrow keys. Walk through a door.
5. Try an activity. Confirm a change or cancel the preview.
6. Leave the building. Resume the walk outside the door.

On the next visit, load the saved character at the square.
Do not repeat the initial coin payment.

## System boundaries

GitHub Pages serves static files under `/miasteczko/`.
The game runs in the browser.
There is no game server.
The browser loads only files from the game site.

| Planned path | Function |
| --- | --- |
| `src/main.ts` | Start the game. Connect the browser to one frame loop. |
| `src/logic/` | Apply movement, activity and purchase rules in pure TypeScript. |
| `src/render/` | Draw the scene, character and camera with Three.js. |
| `src/ui/` | Show icons and controls. Convert input to game actions. |
| `src/strings.ts` | Keep all Polish text for the player in one place. |
| `src/config.ts` | Keep prices, rewards and movement limits in one place. |
| `src/audio/` | Start local music after an input. Apply the mute setting. |
| `src/save/` | Check the save version and values. Read and write localStorage. |
| `public/assets/` | Keep approved game assets here. Do not ship the concept folder. |
| `e2e/` | Test the built site with Playwright. |
| `.sandcastle/` | Keep local development tools separate from the game build. |

## State changes

Input gives the logic a target, a direction or an action.
The logic calculates the next state.
It does not read the clock, the page or Three.js directly.
The renderer reads the state.
It does not change the coin balance.

The town uses one map for paths, solid objects and doors.
The layout source will be `docs/concept/town-layout.md`.
The town image gives the art style only.

Keep each preview separate from the saved state.
On confirmation, check the price and ownership together.
Apply the change and the payment once.
Write one complete save record.
Do not save open menus, unfinished actions or browser events.
If storage fails, continue in memory.
Show a save warning with an icon.

## Delivery

Use one issue, one branch and one pull request per change.
Run the same checks locally and in GitHub Actions.
Require all seven jobs on `main`.
Test the exact build before deployment.
Check the live site after deployment.
Keep the release result separate from the merge result.
