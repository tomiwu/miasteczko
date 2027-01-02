import { ORIGIN } from "./origin";
import { WALK_WAIT } from "./helpers";
import { expect, test, type Page } from "@playwright/test";
import { TOWN } from "../src/logic/townMap";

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
