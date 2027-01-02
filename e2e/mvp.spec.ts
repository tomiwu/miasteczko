import { ORIGIN } from "./origin";
import { MVP_TEST_TIME, ROOM_WAIT, position } from "./helpers";
import { expect, test, type Page } from "@playwright/test";
import * as THREE from "three";
import { EXTRA_OUTFITS } from "../src/choices";
import { buildShops, type ShopId } from "../src/logic/shops";
import { TOWN } from "../src/logic/townMap";
import { createTownView } from "../src/render/townView";

const WIDTH = 1280;
const HEIGHT = 720;
const KEY = "miasteczko.save";
const NEW_STYLES = ["bob", "waves", "buns", "braids", "curls"];
const NEW_OUTFITS = EXTRA_OUTFITS.map(({ id }) => id);

// Converts a ground point to a screen position in the overhead view.
const overhead = createTownView(WIDTH, HEIGHT);
overhead.setOverhead(true);
overhead.camera.updateMatrixWorld();
const shops = buildShops(TOWN);
function screenOf(x: number, z: number): [number, number] {
  const ndc = new THREE.Vector3(x, 0, z).project(overhead.camera);
  return [((ndc.x + 1) / 2) * WIDTH, ((1 - ndc.y) / 2) * HEIGHT];
}

const coins = (page: Page) => page.locator("#coin-count").textContent();
const attr = (page: Page, name: string) =>
  page.locator("#viewport").getAttribute(`data-${name}`);
const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}"), KEY);

// Clicks the door and waits for the room. The character walks there.
async function enter(page: Page, id: ShopId): Promise<void> {
  const door = shops.find((shop) => shop.id === id)!.exit;
  await page.mouse.click(...screenOf(door.x, door.z));
  const panel = id === "salon" ? "#mirror" : "#wardrobe";
  await expect(page.locator(panel)).toBeVisible({ timeout: ROOM_WAIT });
}

async function leave(page: Page): Promise<void> {
  await page.locator("#room-exit").click();
  await expect(page.locator("#room-screen")).toBeHidden();
}

// Buys one item. The price shows first and a double click charges once.
async function buy(page: Page, prefix: string, id: string): Promise<void> {
  const before = Number(await coins(page));
  await page.locator(`#${prefix}-${id}`).click();
  expect(await coins(page)).toBe(String(before));
  const confirm = page.locator(`#${prefix.split("-")[0]}-confirm`);
  await expect(confirm).toBeEnabled();
  await confirm.dblclick();
  await expect(page.locator("#coin-count")).toHaveText(
    String(before - (prefix === "mirror-hairStyle" ? 2 : 4)),
  );
}

test.describe.configure({ timeout: MVP_TEST_TIME });

test("plays the full MVP path and buys every style and outfit", async ({
  page,
}, testInfo) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => {
    if (!request.url().startsWith(ORIGIN)) {
      problems.push(`outside request: ${request.url()}`);
    }
  });
  // The overhead view lets the test click the doors.
  await page.goto("./?view=overhead", { waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.locator("#outfit-button").click();
  await page.locator("#confirm-button").click();
  await page.locator("#town-button").click();
  await expect(page.locator("#viewport")).toHaveAttribute("data-pos", /\d/);
  expect(await coins(page)).toBe("30");

  // One hair style and one outfit leave 24 coins.
  await enter(page, "salon");
  await buy(page, "mirror-hairStyle", "bob");
  await leave(page);
  await enter(page, "clothes");
  await buy(page, "wardrobe-outfit", "hoodie");
  await leave(page);
  expect(await coins(page)).toBe("24");
  expect(await attr(page, "hair")).toMatch(/^bob,/);
  expect(await attr(page, "outfit")).toBe("hoodie");

  // Both changes and the balance stay after a reload, at the square.
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  await expect(page.locator("#viewport")).toHaveAttribute("data-pos", /\d/);
  expect(await coins(page)).toBe("24");
  expect(await attr(page, "hair")).toMatch(/^bob,/);
  expect(await attr(page, "outfit")).toBe("hoodie");
  const [x, z] = await position(page);
  expect(Math.hypot(x - TOWN.spawn.x, z - TOWN.spawn.z)).toBeLessThan(2);
  expect(await saved(page)).toMatchObject({
    coins: 24,
    hairStyles: ["ponytail", "bob"],
    look: { hairStyle: "bob", outfit: "hoodie" },
  });

  // Buy the rest. The full MVP costs 26 coins and leaves 4.
  await enter(page, "salon");
  for (const style of NEW_STYLES.slice(1)) {
    await buy(page, "mirror-hairStyle", style);
  }
  await leave(page);
  await enter(page, "clothes");
  for (const outfit of NEW_OUTFITS.filter((id) => id !== "hoodie")) {
    await buy(page, "wardrobe-outfit", outfit);
  }
  expect(await coins(page)).toBe("4");

  // A second visit changes to any owned outfit for free.
  await page.locator("#wardrobe-outfit-sweater").click();
  await page.locator("#wardrobe-confirm").click();
  expect(await coins(page)).toBe("4");
  await leave(page);
  expect(await attr(page, "outfit")).toBe("sweater");
  expect(await saved(page)).toMatchObject({
    coins: 4,
    hairStyles: ["ponytail", ...NEW_STYLES],
    look: { outfit: "sweater" },
  });
  expect((await saved(page)).outfits).toHaveLength(8);

  // The final town view is a screenshot of the player view after a reload.
  await page.goto("./", { waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  await expect(page.locator("#viewport")).toHaveAttribute("data-pos", /\d/);
  expect(await coins(page)).toBe("4");
  expect(await attr(page, "outfit")).toBe("sweater");
  await testInfo.attach("final-town", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  await page.screenshot({ path: "test-results/mvp-final-town.png" });
  expect(problems).toEqual([]);
});
