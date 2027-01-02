import { expect, test, type Page } from "@playwright/test";
import { createTerrain } from "../src/logic/terrain";
import { TOWN } from "../src/logic/townMap";
import {
  OBSTACLE_TEST_TIME,
  OBSTACLE_WAIT,
  WALK_WAIT,
  frames,
  heading,
  openTown,
  position,
  swing,
  target,
} from "./helpers";

const terrain = createTerrain(TOWN);

// Waits before each animation frame to copy a slow CI runner. Zero means no wait.
async function slowFrames(page: Page, delay: number): Promise<void> {
  await page.addInitScript((wait) => {
    const next = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      next(() => {
        if (wait === 0) {
          return callback(performance.now());
        }
        return window.setTimeout(() => callback(performance.now()), wait);
      }) as number;
  }, delay);
}

// Movement depends on rendered frames. Wait for a state, not for a fixed time.
test.describe.configure({ timeout: OBSTACLE_TEST_TIME });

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
        timeout: WALK_WAIT,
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

// A slow runner draws few frames. The test runs with a 300 ms wait before each frame too.
for (const delay of [0, 300]) {
  test(`stops at a solid object and on key release with ${delay} ms frame delay`, async ({
    page,
  }, testInfo) => {
    await slowFrames(page, delay);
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
      // Count frames, not time. The character is blocked when the position
      // stays the same for 30 frames in a row, however slow each frame is.
      let before = await position(page);
      let since = await frames(page);
      await expect
        .poll(
          async () => {
            // Read the frame first. The position is then not older than the frame.
            const frame = await frames(page);
            const now = await position(page);
            if (now[0] !== before[0] || now[1] !== before[1]) {
              before = now;
              since = frame;
            }
            return frame - since >= 30;
          },
          { timeout: OBSTACLE_WAIT },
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
}

test("walks with a click: target, arrival, cancel and controls", async ({
  page,
}, testInfo) => {
  const problems = await openTown(page);
  expect(await target(page)).toBeNull();

  // A press on a control does not start a walk.
  await page.locator("#town-back").dispatchEvent("pointerdown");
  await page.waitForTimeout(200);
  expect(await target(page)).toBeNull();
  expect(await swing(page)).toBe(0);

  await page.mouse.click(640, 330);
  await expect.poll(() => target(page)).not.toBeNull();
  const goal = (await target(page)) as [number, number];
  // The legs swing during the walk and stop after it.
  await expect.poll(() => swing(page), { intervals: [50] }).toBeGreaterThan(0);
  await testInfo.attach("rear-view-with-target", {
    body: await page.screenshot({
      path: testInfo.outputPath("rear-click.png"),
    }),
    contentType: "image/png",
  });
  await expect.poll(() => target(page), { timeout: WALK_WAIT }).toBeNull();
  // Both values have one decimal. The error is at most 0.1 for each.
  const arrived = await position(page);
  expect(Math.hypot(arrived[0] - goal[0], arrived[1] - goal[1])).toBeLessThan(
    0.25,
  );
  await expect.poll(() => swing(page)).toBe(0);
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
