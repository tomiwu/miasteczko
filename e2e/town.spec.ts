import { ORIGIN } from "./origin";
import { WALK_WAIT } from "./helpers";
import { expect, test, type Page } from "@playwright/test";
import * as THREE from "three";
import { TOWN } from "../src/logic/townMap";
import { createTownView } from "../src/render/townView";

// Mark colors of the overhead test view. They are flat, so pixels match them.
const HOUSE_MARK = [255, 47, 125];
const PLOT_MARK = [255, 176, 0];

async function openTown(page: Page, query = ""): Promise<string[]> {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => {
    if (!request.url().startsWith(ORIGIN)) {
      problems.push(`outside request: ${request.url()}`);
    }
  });
  await page.goto(`./${query}`, { waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.locator("#outfit-button").click();
  await page.locator("#confirm-button").click();
  await page.locator("#town-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  return problems;
}

async function position(page: Page): Promise<[number, number]> {
  const text = await page.locator("#viewport").getAttribute("data-pos");
  const [x, z] = (text ?? "0,0").split(",").map(Number);
  return [x ?? 0, z ?? 0];
}

// Counts canvas pixels close to a color. The read happens in the browser.
async function countColor(page: Page, rgb: number[]): Promise<number> {
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
  return page.locator("#viewport canvas").evaluate((el, want) => {
    const source = el as HTMLCanvasElement;
    const copy = document.createElement("canvas");
    copy.width = source.width;
    copy.height = source.height;
    const ctx = copy.getContext("2d") as CanvasRenderingContext2D;
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      const near = want.every((c, k) => Math.abs((data[i + k] ?? 0) - c) <= 6);
      count += near ? 1 : 0;
    }
    return count;
  }, rgb);
}

test("starts on the market square and walks with the arrow keys and a click", async ({
  page,
}, testInfo) => {
  const problems = await openTown(page);
  await expect(page.locator("#viewport")).toHaveAttribute(
    "data-pos",
    `${TOWN.spawn.x.toFixed(1)},${TOWN.spawn.z.toFixed(1)}`,
  );
  expect(await countColor(page, HOUSE_MARK)).toBe(0);
  expect(await countColor(page, PLOT_MARK)).toBe(0);
  await expect(page.locator("#town-hint")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("town-play.png") });

  const start = await position(page);
  // Movement depends on rendered frames. Wait for the distance, not a fixed time.
  await page.keyboard.down("ArrowUp");
  try {
    await expect
      .poll(
        async () => {
          const current = await position(page);
          return Math.hypot(current[0] - start[0], current[1] - start[1]);
        },
        { timeout: WALK_WAIT },
      )
      .toBeGreaterThan(2);
  } finally {
    await page.keyboard.up("ArrowUp");
  }
  const afterKeys = await position(page);
  expect(
    Math.hypot(afterKeys[0] - start[0], afterKeys[1] - start[1]),
  ).toBeGreaterThan(2);

  // The character stops when the page loses focus during a key press.
  await page.keyboard.down("ArrowUp");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.waitForTimeout(200);
  const afterBlur = await position(page);
  await page.waitForTimeout(400);
  expect(await position(page)).toEqual(afterBlur);
  await page.keyboard.up("ArrowUp");

  // A click on the ground in front of the camera starts a walk.
  await page.mouse.click(640, 330);
  await expect
    .poll(
      async () => {
        const current = await position(page);
        return Math.hypot(current[0] - afterBlur[0], current[1] - afterBlur[1]);
      },
      { timeout: WALK_WAIT },
    )
    .toBeGreaterThan(2);
  const afterClick = await position(page);
  expect(
    Math.hypot(afterClick[0] - afterBlur[0], afterClick[1] - afterBlur[1]),
  ).toBeGreaterThan(2);
  expect(problems).toEqual([]);
});

for (const { id } of TOWN.landmarks) {
  test(`captures the player view at the landmark ${id}`, async ({
    page,
  }, testInfo) => {
    const problems = await openTown(page, `?view=${id}`);
    // Wait for two frames. The town must be drawn before the picture.
    expect(await countColor(page, HOUSE_MARK)).toBe(0);
    await expect(page.locator("#viewport")).not.toHaveAttribute(
      "data-pos",
      `${TOWN.spawn.x.toFixed(1)},${TOWN.spawn.z.toFixed(1)}`,
    );
    await testInfo.attach(`landmark-${id}`, {
      body: await page.screenshot({
        path: testInfo.outputPath(`landmark-${id}.png`),
      }),
      contentType: "image/png",
    });
    expect(problems).toEqual([]);
  });
}

test("shows the two site types and their routes in the overhead view only", async ({
  page,
}, testInfo) => {
  const problems = await openTown(page, "?view=overhead");
  const houses = await countColor(page, HOUSE_MARK);
  const plots = await countColor(page, PLOT_MARK);
  expect(houses).toBeGreaterThan(500);
  expect(plots).toBeGreaterThan(500);
  await testInfo.attach("overhead-test-view", {
    // The hint covers the road bridge. Hide it in the picture.
    body: await page.screenshot({
      path: testInfo.outputPath("overhead.png"),
      style: "#town-hint { visibility: hidden; }",
    }),
    contentType: "image/png",
  });
  expect(problems).toEqual([]);
});

test("shows the river from above and from the pedestrian bridge ramp", async ({
  page,
}, testInfo) => {
  const problems = await openTown(page, "?view=overhead");
  for (const view of ["overhead", "pedestrian"]) {
    if (view === "pedestrian") {
      await page.goto("./?view=pedestrian");
      await page.locator("#start-button").click();
      await expect(page.locator("#town-screen")).toBeVisible();
    }
    const marks = await countColor(page, HOUSE_MARK);
    expect(marks > 500).toBe(view === "overhead");
    // Both pictures must show the blue river.
    expect(await countColor(page, [67, 166, 198])).toBeGreaterThan(1000);
    await testInfo.attach(`terrain-${view}`, {
      body: await page.screenshot({
        path: testInfo.outputPath(`terrain-${view}.png`),
        style: "#town-hint { visibility: hidden; }",
      }),
      contentType: "image/png",
    });
    expect(problems).toEqual([]);
  }
});

// Finds the strong parcel borders in the overhead picture. Each border is one
// blue-violet ring. The function returns the middle point of each ring.
async function borderCentres(page: Page): Promise<[number, number][]> {
  return page.locator("#viewport canvas").evaluate((el) => {
    const source = el as HTMLCanvasElement;
    const copy = document.createElement("canvas");
    copy.width = source.width;
    copy.height = source.height;
    const ctx = copy.getContext("2d") as CanvasRenderingContext2D;
    ctx.drawImage(source, 0, 0);
    const { width, height } = copy;
    const data = ctx.getImageData(0, 0, width, height).data;
    const isBorder = (i: number) =>
      (data[i + 2] ?? 0) > 150 &&
      (data[i + 2] ?? 0) - (data[i + 1] ?? 0) > 90 &&
      (data[i] ?? 0) < 140;
    const seen = new Uint8Array(width * height);
    const centres: [number, number][] = [];
    for (let start = 0; start < width * height; start++) {
      if (seen[start] || !isBorder(start * 4)) continue;
      const stack = [start];
      seen[start] = 1;
      let count = 0;
      let sx = 0;
      let sy = 0;
      while (stack.length > 0) {
        const at = stack.pop() as number;
        const x = at % width;
        const y = Math.floor(at / width);
        count++;
        sx += x;
        sy += y;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            const next = ny * width + nx;
            const inside = nx >= 0 && ny >= 0 && nx < width && ny < height;
            if (inside && !seen[next] && isBorder(next * 4)) {
              seen[next] = 1;
              stack.push(next);
            }
          }
        }
      }
      // A small speck is not a border.
      if (count > 40) centres.push([sx / count / width, sy / count / height]);
    }
    return centres;
  });
}

test("shows 12 parcel borders in the overhead view, and none on the southwest bank or the parks", async ({
  page,
}, testInfo) => {
  const problems = await openTown(page, "?view=overhead");
  const found = await borderCentres(page);
  // The test view has the same camera as the game.
  const view = createTownView(1280, 720);
  view.setOverhead(true);
  view.camera.updateMatrixWorld();
  const expected = TOWN.parcels.map((p) => {
    const ndc = new THREE.Vector3(p.box.x, 0, p.box.z).project(view.camera);
    return { id: p.id, x: (ndc.x + 1) / 2, y: (1 - ndc.y) / 2 };
  });
  expect(found).toHaveLength(12);
  // Each ring is on one parcel. Two rings never share a parcel.
  const near = found.map(([x, y]) =>
    expected.find((e) => Math.hypot(e.x - x, e.y - y) < 0.02),
  );
  expect(near.every((e) => e !== undefined)).toBe(true);
  expect(new Set(near.map((e) => e?.id)).size).toBe(12);
  await testInfo.attach("overhead-parcels", {
    body: await page.screenshot({
      path: testInfo.outputPath("overhead-parcels.png"),
      style: "#town-hint { visibility: hidden; }",
    }),
    contentType: "image/png",
  });
  expect(problems).toEqual([]);
});
