import { expect, test } from "@playwright/test";
import { createTerrain } from "../src/logic/terrain";
import { TOWN } from "../src/logic/townMap";
import { heading, openTown, position, target } from "./helpers";

const terrain = createTerrain(TOWN);

// Movement depends on rendered frames. Wait for a state, not for a fixed time.
test.describe.configure({ timeout: 60_000 });

test("turns with the arrow keys and stops the turn on release", async ({
  page,
}, testInfo) => {
  const problems = await openTown(page);
  const start = await position(page);
  const startHeading = await heading(page);

  // A turn changes the heading and not the place.
  await page.keyboard.down("ArrowLeft");
  try {
    await expect
      .poll(async () => (await heading(page)) - startHeading, {
        timeout: 10_000,
      })
      .toBeGreaterThan(0.5);
  } finally {
    await page.keyboard.up("ArrowLeft");
  }
  const turned = await heading(page);
  await page.waitForTimeout(300);
  expect(await heading(page)).toBe(turned);
  expect(await position(page)).toEqual(start);
  await testInfo.attach("rear-view-after-turn", {
    body: await page.screenshot({ path: testInfo.outputPath("rear-turn.png") }),
    contentType: "image/png",
  });

  expect(problems).toEqual([]);
});

test("stops at a solid object and on key release", async ({
  page,
}, testInfo) => {
  const problems = await openTown(page);
  const start = await position(page);
  await page.keyboard.down("ArrowUp");
  try {
    // The first frames can pass before the key press has an effect.
    await expect
      .poll(async () => {
        const now = await position(page);
        return Math.hypot(now[0] - start[0], now[1] - start[1]);
      })
      .toBeGreaterThan(2);
    let before = await position(page);
    await expect
      .poll(
        async () => {
          await page.waitForTimeout(400);
          const now = await position(page);
          const still = now[0] === before[0] && now[1] === before[1];
          before = now;
          return still;
        },
        { timeout: 40_000 },
      )
      .toBe(true);
    // The key is still down. The object holds the character.
    const blocked = await position(page);
    expect(
      Math.hypot(blocked[0] - start[0], blocked[1] - start[1]),
    ).toBeGreaterThan(10);
    // The position has one decimal. The solid object is a short way ahead.
    const way = await heading(page);
    expect(
      terrain.canStand({
        x: blocked[0] + Math.sin(way),
        z: blocked[1] + Math.cos(way),
      }),
    ).toBe(false);
    await testInfo.attach("rear-view-at-obstacle", {
      body: await page.screenshot({
        path: testInfo.outputPath("rear-obstacle.png"),
      }),
      contentType: "image/png",
    });
  } finally {
    await page.keyboard.up("ArrowUp");
  }
  expect(problems).toEqual([]);
});

test("walks with a click: target, arrival, cancel and controls", async ({
  page,
}, testInfo) => {
  const problems = await openTown(page);
  expect(await target(page)).toBeNull();

  // A press on a control does not start a walk.
  await page.locator("#town-back").dispatchEvent("pointerdown");
  await page.waitForTimeout(200);
  expect(await target(page)).toBeNull();

  await page.mouse.click(640, 330);
  await expect.poll(() => target(page)).not.toBeNull();
  const goal = (await target(page)) as [number, number];
  await testInfo.attach("rear-view-with-target", {
    body: await page.screenshot({
      path: testInfo.outputPath("rear-click.png"),
    }),
    contentType: "image/png",
  });
  await expect.poll(() => target(page), { timeout: 40_000 }).toBeNull();
  // Both values have one decimal. The error is at most 0.1 for each.
  const arrived = await position(page);
  expect(Math.hypot(arrived[0] - goal[0], arrived[1] - goal[1])).toBeLessThan(
    0.25,
  );
  await page.waitForTimeout(300);
  expect(await position(page)).toEqual(arrived);

  // An arrow key cancels the click target.
  await page.mouse.click(640, 330);
  await expect.poll(() => target(page)).not.toBeNull();
  await page.keyboard.down("ArrowLeft");
  await expect.poll(() => target(page)).toBeNull();
  await page.keyboard.up("ArrowLeft");
  const cancelled = await position(page);
  await page.waitForTimeout(300);
  expect(await position(page)).toEqual(cancelled);
  expect(problems).toEqual([]);
});
