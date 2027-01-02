import { expect, test, type Page } from "@playwright/test";
import { createTerrain } from "../src/logic/terrain";
import { TOWN } from "../src/logic/townMap";
import { OBSTACLE_TEST_TIME, OBSTACLE_WAIT, frames, openTown } from "./helpers";

const terrain = createTerrain(TOWN);

// The game writes each townsperson as "x,z". The list has one item for each.
async function crowd(page: Page): Promise<[number, number][]> {
  const text = await page.locator("#viewport").getAttribute("data-crowd");
  return (text ?? "")
    .split(";")
    .filter((item) => item !== "")
    .map((item) => {
      const [x, z] = item.split(",").map(Number);
      return [x ?? 0, z ?? 0];
    });
}

// Movement depends on rendered frames. Wait for a state, not for a fixed time.
test.describe.configure({ timeout: OBSTACLE_TEST_TIME });

test("shows 8 to 12 townspeople who walk and never enter a solid object", async ({
  page,
}) => {
  const problems = await openTown(page);
  await expect
    .poll(async () => (await crowd(page)).length)
    .toBeGreaterThanOrEqual(8);
  const start = await crowd(page);
  expect(start.length).toBeLessThanOrEqual(12);

  // Read the positions on many frames. A townsperson must stay on free ground.
  let last = start;
  const moved = new Set<number>();
  let seen = await frames(page);
  await expect
    .poll(
      async () => {
        const now = await frames(page);
        if (now === seen) return moved.size;
        seen = now;
        last = await crowd(page);
        last.forEach(([x, z], i) => {
          expect(terrain.canStand({ x, z })).toBe(true);
          const [x0, z0] = start[i]!;
          if (Math.hypot(x - x0, z - z0) > 1) moved.add(i);
        });
        return moved.size;
      },
      { timeout: OBSTACLE_WAIT, intervals: [100] },
    )
    .toBeGreaterThanOrEqual(4);
  expect(last).toHaveLength(start.length);
  expect(problems).toEqual([]);
});
