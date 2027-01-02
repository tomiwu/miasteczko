import { ORIGIN } from "./origin";
import { ROOM_WAIT } from "./helpers";
import { expect, test, type Page } from "@playwright/test";
import * as THREE from "three";
import { TRIGGER_RADIUS, buildShops } from "../src/logic/shops";
import { TOWN } from "../src/logic/townMap";
import { createTownView } from "../src/render/townView";

const WIDTH = 1280;
const HEIGHT = 720;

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
  const [shop] = buildShops(TOWN);
  const wall = shop!.site.boundary;
  await page.mouse.click(...screenOf(wall));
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
