import { ORIGIN } from "./origin";
import { ROOM_WAIT, openTown as openPlayView, target } from "./helpers";
import { expect, test, type Page } from "@playwright/test";
import * as THREE from "three";
import { SHOP_SITES, TRIGGER_RADIUS, buildShops } from "../src/logic/shops";
import { TOWN } from "../src/logic/townMap";
import { createTownView } from "../src/render/townView";

const WIDTH = 1280;
const HEIGHT = 720;

test.use({ hasTouch: true });

async function openTown(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => {
    if (!request.url().startsWith(ORIGIN)) {
      problems.push(`outside request: ${request.url()}`);
    }
  });
  // The overhead view lets the test click a known ground point.
  await page.goto("./?view=overhead", { waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.locator("#outfit-button").click();
  await page.locator("#confirm-button").click();
  await page.locator("#town-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  return problems;
}

// Converts a ground point to a screen position in the overhead view.
const overhead = createTownView(WIDTH, HEIGHT);
overhead.setOverhead(true);
// The projection needs the camera matrix. The game updates it at each frame.
overhead.camera.updateMatrixWorld();
function screenOf(p: { x: number; z: number }): [number, number] {
  const ndc = new THREE.Vector3(p.x, 0, p.z).project(overhead.camera);
  return [((ndc.x + 1) / 2) * WIDTH, ((1 - ndc.y) / 2) * HEIGHT];
}

async function position(page: Page): Promise<[number, number]> {
  const text = await page.locator("#viewport").getAttribute("data-pos");
  const [x, z] = (text ?? "0,0").split(",").map(Number);
  return [x ?? 0, z ?? 0];
}

const format = (p: { x: number; z: number }): string =>
  `${p.x.toFixed(1)},${p.z.toFixed(1)}`;

for (const shop of buildShops(TOWN)) {
  test(`walks into the ${shop.id} door, leaves and visits a second time`, async ({
    page,
  }, testInfo) => {
    const problems = await openTown(page);
    const room = page.locator("#room-screen");
    await expect(room).toBeHidden();
    await expect(page.locator(".shop-tag")).toHaveCount(2);

    await page.mouse.click(...screenOf(shop.exit));
    await expect(room).toBeVisible({ timeout: ROOM_WAIT });
    await expect(page.locator("#room-screen")).toHaveAttribute(
      "data-shop",
      shop.id,
    );
    await testInfo.attach(`room-${shop.id}`, {
      body: await page.screenshot(),
      contentType: "image/png",
    });

    // The town is still while the room is open.
    const inRoom = await position(page);
    await page.keyboard.press("ArrowUp");
    await page.mouse.click(640, 360);
    await page.waitForTimeout(400);
    expect(await position(page)).toEqual(inRoom);

    // The exit control closes the room. The click on it does not start a walk.
    await page.locator("#room-exit").click();
    await expect(room).toBeHidden();
    await expect(page.locator("#town-screen")).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page.locator("#viewport")).toHaveAttribute(
      "data-pos",
      format(shop.exit),
    );
    await expect(room).toBeHidden();

    // A second visit: walk away, then back into the same door.
    await page.mouse.click(...screenOf(TOWN.spawn));
    await expect
      .poll(
        async () => {
          const [x, z] = await position(page);
          return Math.hypot(x - shop.exit.x, z - shop.exit.z);
        },
        { timeout: ROOM_WAIT },
      )
      .toBeGreaterThan(TRIGGER_RADIUS * 3);
    await expect(room).toBeHidden();
    await page.mouse.click(...screenOf(shop.exit));
    await expect(room).toBeVisible({ timeout: ROOM_WAIT });
    await page.locator("#room-exit").click();
    await expect(room).toBeHidden();
    expect(problems).toEqual([]);
  });
}

test("a click on a wall or a control does not open a room", async ({
  page,
}) => {
  const problems = await openTown(page);
  // A click on a shop walks to its door. Use a house that is not a shop.
  const shopSites = Object.values(SHOP_SITES);
  const house = TOWN.sites.find(
    (site) => site.type === "house" && !shopSites.includes(site.id),
  );
  await page.mouse.click(...screenOf(house!.boundary));
  // Wait until the walk ends. A wall must not open a room.
  let last = await position(page);
  await expect
    .poll(
      async () => {
        const now = await position(page);
        const moved = Math.hypot(now[0] - last[0], now[1] - last[1]);
        last = now;
        return moved;
      },
      { timeout: ROOM_WAIT, intervals: [500] },
    )
    .toBe(0);
  await expect(page.locator("#room-screen")).toBeHidden();
  // A click on the hint text is not a door. The walker stays in the town.
  await page.locator("#town-hint").click({ force: true });
  await page.waitForTimeout(300);
  await expect(page.locator("#room-screen")).toBeHidden();
  expect(problems).toEqual([]);
});

for (const shop of buildShops(TOWN)) {
  test(`a click on the ${shop.id} button walks to the shop and opens it`, async ({
    page,
  }, testInfo) => {
    const problems = await openPlayView(page);
    const room = page.locator("#room-screen");
    const button = page.locator(`#go-${shop.id}`);
    const color = () =>
      button.evaluate((node) => getComputedStyle(node).backgroundColor);
    const idle = await color();
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(48);

    // Press at the top edge. The pressed state must not lose the click.
    await page.mouse.move(box.x + box.width / 2, box.y + 2);
    await expect.poll(color).not.toBe(idle);
    const hover = await color();
    await page.mouse.down();
    await expect.poll(color).not.toBe(hover);
    await testInfo.attach(`button-${shop.id}-pressed`, {
      body: await page.screenshot(),
      contentType: "image/png",
    });
    // The press alone does not start a walk to the ground below the button.
    await page.waitForTimeout(300);
    expect(await target(page)).toBeNull();
    await page.mouse.up();

    await expect
      .poll(() => target(page))
      .toEqual(format(shop.exit).split(",").map(Number));
    await expect(room).toBeVisible({ timeout: ROOM_WAIT });
    await expect(room).toHaveAttribute("data-shop", shop.id);

    // A tap on the icon opens the same shop again at its door.
    await page.locator("#room-exit").click();
    await expect(room).toBeHidden();
    await button.locator(".icon").tap();
    await expect(room).toBeVisible({ timeout: ROOM_WAIT });
    await expect(room).toHaveAttribute("data-shop", shop.id);
    expect(problems).toEqual([]);
  });

  test(`a click on the ${shop.id} building walks to its door`, async ({
    page,
  }) => {
    const problems = await openTown(page);
    await page.mouse.click(...screenOf(shop.site.boundary));
    const room = page.locator("#room-screen");
    await expect(room).toBeVisible({ timeout: ROOM_WAIT });
    await expect(room).toHaveAttribute("data-shop", shop.id);
    expect(problems).toEqual([]);
  });
}

test("no click on a town button reaches the ground", async ({ page }) => {
  const problems = await openPlayView(page);
  // Record each press that reaches the 3D view.
  await page.evaluate(() => {
    const view = document.getElementById("viewport")!;
    view.addEventListener("pointerdown", () => (view.dataset["hit"] = "yes"));
  });
  const view = page.locator("#viewport");
  const buttons = await page.locator("button:visible").all();
  expect(buttons.length).toBeGreaterThanOrEqual(4);
  for (const button of buttons) {
    const box = (await button.boundingBox())!;
    const middle = box.y + box.height / 2;
    for (const x of [box.x + 3, box.x + box.width / 2, box.x + box.width - 3]) {
      await page.mouse.move(x, middle);
      await page.mouse.down();
      // Release away from the button. The press counts, but not as a click.
      await page.mouse.move(640, 20);
      await page.mouse.up();
    }
  }
  // A press between the two shop buttons does not reach the ground.
  const first = (await page.locator("#go-salon").boundingBox())!;
  await page.mouse.click(first.x + 40, first.y + first.height + 8);
  await expect(view).not.toHaveAttribute("data-hit", "yes");
  expect(await target(page)).toBeNull();
  // The ground itself still takes a press.
  await page.mouse.click(640, 330);
  await expect(view).toHaveAttribute("data-hit", "yes");
  expect(problems).toEqual([]);
});
