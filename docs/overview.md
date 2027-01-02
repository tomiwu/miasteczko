# Miasteczko: system overview

This document describes the planned game.
See the [product requirements](PRD.md), the [stack decision](adr/0001-stack.md)
and the [glossary](../GLOSSARY.md).

## Player path

1. Open the title screen in desktop Chrome.
2. Make a character in the 3D preview. Use an invented name.
3. Start on the market square in the town.
4. Click a path or use the arrow keys. Walk through a door.
5. Try an activity. Confirm a change or cancel the preview.
6. Leave the building. Resume the walk outside the door.

On the next visit, load the saved character at the square.
Do not repeat the initial coin payment.

### Creator check, 1 January 2027

The local release passed the test in Chrome 156.0.8078.47 at 1280 × 720 CSS pixels.
The test tried all four outfits, went back to change the eyes and checked all six choices.
The confirmed character stayed on the pedestal until the player opened the town.
The game keeps the character and all four free outfits in memory.
After deployment, check the live revision and record the result.

### Save

The first confirmation gives 30 coins once.
It marks the chosen hair style and the four start outfits as owned.
The game shows the balance with a coin icon.

The game keeps one versioned record in the localStorage key `miasteczko.save`.
The record has a limit of 64 KiB.
The game writes it only after a confirmed change.
The record keeps the IDs of the owned parcels. It does not keep a position.
A player with a saved character starts on the market square after a reload.

### Salon mirror

The hair salon opens a mirror view. It shows the confirmed character first.
The player can try the six creator hair styles and the eight colors.
A price badge with a coin icon shows on each style that the player does not own.
A new style costs 2 coins once. A color is free.

A preview changes only the mirror picture. It never changes the balance.
The price shows on the style and in a note before the confirm.
The confirm button keeps the hair in the town and in the save.
A new style costs 2 coins once. It joins the owned styles in the same change as the new balance and the new hair.
The game saves the whole result. An owned style and a color cost nothing.
A balance below the price locks the confirm button, and the game changes nothing.
The cancel button and the exit button drop an unfinished preview. They are free.
One rule in `src/logic/purchase.ts` takes the balance, the owned IDs, an item ID and a price.
It gives the same result for a double click: the second confirm finds an owned style and charges nothing.
The `e2e/mirror.spec.ts` test checks preview, cancel, exit, a free confirm and a reload.
The `e2e/buy.spec.ts` test buys all five new styles from a fresh save and checks that 20 coins remain.
It also checks a double click, a free owned style and a reload.
It compares the hair in the mirror with the hair of the town character.
After deployment, check the mirror on the live site and record the result.

### Fitting room

The clothes shop opens a fitting room. It shows the confirmed character first, in the 3D preview.
The player can try eight outfits: the four start outfits and four extra outfits.
The extra outfits are a striped shirt with short trousers, a hoodie, a check skirt and a yellow coat.
Each one has its own shape or pattern.
Every outfit button shows a heart when the player owns the outfit, or a price of 4 coins when the player does not.
The note under the mirror shows the name of the outfit with the same heart or price.

A preview changes only the 3D character. It never changes the balance or the save.
The note shows the price before the confirm. A lock shows a low balance.
The confirm button wears the outfit and keeps it in the town and in the save.
A new outfit costs 4 coins once. The outfit, the look and the balance change together.
The game saves the whole result. An owned outfit is free, so a second visit can wear any owned outfit.
A low balance keeps a new outfit as a preview. Exact funds are enough.
The cancel button and the exit button drop an unfinished preview. They are free.
The rules are in `src/logic/wardrobe.ts`. The price uses the shared rule in `src/logic/purchase.ts`.
The creator offers the four start outfits only, so a new character never starts in an extra outfit.
The `e2e/wardrobe.spec.ts` test previews all eight outfits and checks that the balance stays the same.
It captures the shop view, wears an owned outfit and checks the town after a reload.

### Full MVP path check

The `e2e/mvp.spec.ts` test runs the release build in Playwright.
It starts a new character with 30 coins, walks to the salon and the shop,
and buys one hair style and one outfit. It reloads at the square and checks both changes and 24 coins.
Then it buys all other styles and outfits and checks 4 coins and the save.
It wears a start outfit for free on a second visit, reloads and captures the final town view.

### Live check

After the first deployment, open the live site in a fresh browser profile and repeat this path.
Check the town, the mirror, the fitting room, both purchases, the reload and the balance of 24 coins.
Then buy the rest and check the balance of 4 coins.
Live result: not recorded yet. The deployment has not run for this change.
Record the revision and the result here after the deployment.

### Sound

The game makes one calm music loop in code. It uses no audio file and no network.
The loop starts after the first pointer or key input, unless the player muted it.
One mute button is visible on every screen, in the top left corner of the HUD.
The mute setting has its own localStorage key, `miasteczko.muted`.
It works before the first save exists and it stays when a save is unreadable.
A screen change never starts or stops the music. Only the first input and the mute button do.
The game has no sound cue, so no cue is lost when the sound is off.
The tests use an in-memory audio fake and check that only one loop plays.

| Case | Result |
| --- | --- |
| No record | The player makes a character. |
| Record from version 0 | The game adds the free items and keeps the balance. It gives no coins. |
| Record from version 1 | The game adds an empty list of owned parcels. It keeps all other progress. |
| Record with a parcel ID that is not on the map | The game ignores that ID. It keeps all other progress. |
| Invalid, too large or unknown version | The game keeps the record. The player plays in memory. |
| Player confirms a reset | The game removes the unreadable record. |
| Storage fails or is full | The game shows a warning icon. The player plays in memory. |

The game does not send the save. The `e2e/save.spec.ts` test checks this.
After deployment, open the live site in a fresh browser profile.
Check the save, the balance and the restored character, and record the result.

## Home after the MVP

Start Home only when the town map and the full MVP path are complete.
Show icons with simple Polish text.
The player can choose a free house or an empty plot.
On a plot, she builds a house from ready-made walls, a roof, a door and windows.
She can preview the colors before she confirms the house.
Neither choice costs coins.

The player walks through the front door to enter her home.
Inside, she can buy furniture for 2 coins per item.
She can move each item she owns for free.
Keep the exit clear.
Return her to the street outside the same door.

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

The town uses one map for paths, solid objects, doors and home sites.
Use `docs/concept/town-layout.md` when it is on `main`.
The town image gives the art style only.
Keep the church and its separate bell tower on the old town bank.
Keep the castle and the thermal park across the river.

During the MVP, reserve houses and plots without Home controls.
Use natural gaps along residential streets for plots.
Keep landmarks, public spaces and routes clear.
Give each site a stable ID, a boundary and a door position.
After confirmation, use the same boundary for the house model and the solid walls.
Connect its door to the street.

Keep each preview separate from the saved state.
On confirmation, check the price and ownership together.
Apply the change and the payment once.
Write one complete save record.
Keep the site ID, parts, colors, furniture and item positions with the coin balance in localStorage.
If an older save has no home, keep the previous progress.
On reload, restore the house on the map before the player leaves the square.
Do not save open menus, unfinished actions or browser events.
If storage fails, continue in memory.
Show a save warning with an icon.

## Town map

`src/logic/townMap.ts` holds the one town map.
It uses the coordinates in `docs/concept/town-layout.md`.
One scale, `SCALE`, converts metres to world units.
`src/logic/river.ts` holds the two banks of the river. They come from the PNG map.
The streets, bridges and sites also follow the PNG map.
A free house stands on a real building. A plot is in a real gap.
The two bridge decks are the only ground over the river.
The wooden castle bridge is short and stays on the castle bank.

The map also lists the streets and the Home sites.
A free house is solid. A building plot is empty.
Each site has an ID, a type, a boundary and a door on a street.
Tests compare the map with the layout table and the PNG pixels.

### Parcels

`src/logic/parcels.ts` divides the free land into parcels.
A parcel is plain data. It has a stable string ID, a box on the town map, an access point, a price in coins and an owner.
The owner is `null` or a player ID. The local player is `me`. A server can send the same data later.
The prices are in `src/config.ts`. A free house costs 20 coins. An empty plot costs 10 coins.

`src/logic/housing.ts` holds the zoning plan. It is a list of allowed building areas, in layout metres.
A parcel is allowed only when its centre is inside one of these areas.
The areas are the housing blocks north, east and south-east of the market square, on the old town bank.
The old town core, the market square, the church grounds, the parks, the service areas, the river and the southwest bank have no area.
The town has 12 parcels:

- 3 free houses for sale: `parcel-house-south-1`, `-2` and `-3`.
- 9 plots for a new house: `parcel-plot-north-1`, `parcel-plot-east-1` and 7 plots with an ID that starts with `parcel-grass-`.

The game searches all free grass in a fixed order and then keeps only the parcels in an allowed area.
So a kept parcel has the same ID and the same place as before. The shop houses are not parcels.
Each parcel has free ground on every side, so the character can walk around it.
Its access point is on the side that is closest to a street or a path.
A removed parcel area is normal ground with trees. A tree keeps off each parcel that stays.
A house on every parcel still leaves a route to each access point.
The map lists every parcel as free. The save sets the owner.
The save keeps only the IDs of the owned parcels. Do not change an ID after a release.
A test fails when a change to the map moves a parcel.
The game ignores a saved parcel ID that is not on the map any more. It keeps the other IDs and does not fail.

The town shows soft white borders on the ground.
Each free parcel has a small sign with a house icon, a coin and the price. The sign has no letters.
The overhead view shows thick dark borders, also through the trees.
The view removes the sign of an owned parcel.
This change has no buy control. A later change adds it.

`src/logic/path.ts` routes a click. A route to the other bank uses a bridge.
`src/logic/walker.ts` moves the character with the arrow keys or along a route.
Both controls use the same terrain check, so the character stays out of the river.
The play camera stays behind the character.

`src/logic/gait.ts` holds the walk cycle of the player and the townspeople.
The distance of each move and the game time give the speed. The frame rate has no effect.
A faster walk has quicker and longer steps, so the feet follow the ground.
Each arm swings against its leg, and the body bounces once for each step.
When the character stops or pushes against a wall, the legs stop and the body shows a small breath.
`src/render/pose.ts` puts this pose on the 3D model. Each outfit has two legs that turn at the hip.

Open `/miasteczko/?view=overhead` for the overhead test view.
It marks houses and plots with two colors.
It also marks the route from the market square to each door.
The play view never shows these marks.
The Playwright test attaches a picture of this view.

Open `/miasteczko/?view=castle` for the player view at the castle.
Use `church`, `tower`, `townhall` or `thermal` for the other landmarks.
The Playwright test attaches a picture of each player view.

The camera stands behind the player. A building or a tree can be between them.
The play view hides that building or tree, so the player stays visible.
The overhead view shows all buildings and trees.

### Town scene check, 1 January 2027

The local release ran in Chrome 156.0.8078.47 at 1280 × 720 CSS pixels.
The player walked around the market square for 60 seconds after the scene loaded.
The median rate was 12.0 frames per second for 612 frame intervals on SwiftShader.
This software test did not meet the limit of 30 frames per second.
Repeat the test on the target device with integrated graphics.
Check the live revision after deployment.

## Shop doors

`src/logic/shops.ts` links the hair salon and the clothes shop to the door anchors of two free houses.
Each door has a round sign with an icon. The town screen lists each icon with its invented name.
The character enters when it stands within `TRIGGER_RADIUS` of the door anchor.
A wall keeps the character farther away, so a wall cannot open a room.
A click only sets a route. Only a walk into the door opens a room.
The shop buttons in the top right corner set a route to the shop door.
A click on a shop building or its sign does the same.
Other shop doors stay closed along this route.
`src/render/shopTargets.ts` makes the click box 1 unit larger than the building on each side.
A shop that the camera view hides, or that is behind a different building, gets no click.

The room opens once. The town ignores clicks and keys while it is open.
The exit control puts the character on the same door anchor and clears the route.
The door stays locked until the character leaves the trigger.
A click on the same shop or its button unlocks the door and opens the room again.
The look of the character does not change. The room has no activity yet.

## Delivery

Use one issue, one branch and one pull request per change.
Run the same checks locally and in GitHub Actions.
Require the final CI job `gate` on `main`. It passes only when every CI job succeeds.
Test the exact build before deployment.
Check the live site after deployment.
Keep the release result separate from the merge result.

## Townspeople

`src/logic/townsfolk.ts` makes 10 townspeople with a fixed seed, so tests repeat.
Each one has an invented look from the same options as the player. It has no real name.
The look uses the same character model and parts as the player.
A townsperson is an `OtherCharacter` (`src/logic/otherCharacter.ts`).
It has a position, a direction, a look, an animation and an emoji.
The renderer `src/render/others.ts` reads only this entity.
A real player can use the same entity later.

A townsperson walks a route between stops.
The stops are street points, the two shop doors and the benches.
It waits at a shop door or a bench. The router `src/logic/path.ts` makes the routes.
The walk uses the same terrain check as the player, so it stays out of solid objects and the river.
A townsperson stops if the player or another townsperson is in the way.
It then steps to the side. If it cannot move for 3 seconds, it picks a new stop.

When the player comes within 5 units, the townsperson turns and waves.
A bubble shows a heart or a star. The bubble has no text.
The townsperson waves again only after 20 seconds.

Unit tests in `src/logic/townsfolk.test.ts` check the look, the seed, the waypoints, the waves and the space between bodies.
The browser test `e2e/townspeople.spec.ts` checks that townspeople move and stay on free ground.
The town draws only the townspeople within the fog distance, to keep the frame rate high.
`src/render/mergeFigure.ts` joins the parts of each townsperson. It keeps the arms and the legs separate, because they move.
One figure needs about 12 draw calls and not 55.

### Townspeople frame rate check, 2 January 2027

This check is older than the separate legs. They add up to 4 draw calls for each townsperson in view.

The local release ran in Chrome at 1280 × 720 CSS pixels on SwiftShader, four times for each version.
The table shows the mean of the median frame rates.

| Version              | Player stands | Player turns | Most draw calls |
| -------------------- | ------------- | ------------ | --------------- |
| Without townspeople  | 13.0          | 28.9         | 174             |
| With 10 townspeople  | 11.7          | 19.5         | 251             |

This software test did not meet the limit of 30 frames per second, with or without townspeople.
Repeat the test on the target device with integrated graphics.
