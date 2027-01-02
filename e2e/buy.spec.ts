import { ROOM_WAIT } from "./helpers";
import { expect, test, type Page } from "@playwright/test";
import * as THREE from "three";
import { buildShops } from "../src/logic/shops";
import { TOWN } from "../src/logic/townMap";
import { createTownView } from "../src/render/townView";

const WIDTH = 1280;
const HEIGHT = 720;
const KEY = "miasteczko.save";
const NEW_STYLES = ["bob", "waves", "buns", "braids", "curls"];

// Converts a ground point to a screen position in the overhead view.
const overhead = createTownView(WIDTH, HEIGHT);
overhead.setOverhead(true);
overhead.camera.updateMatrixWorld();
const salon = buildShops(TOWN).find((shop) => shop.id === "salon")!;
const [doorX, doorY] = (() => {
  const ndc = new THREE.Vector3(salon.exit.x, 0, salon.exit.z).project(
    overhead.camera,
  );
  return [((ndc.x + 1) / 2) * WIDTH, ((1 - ndc.y) / 2) * HEIGHT] as const;
})();

const coins = (page: Page) => page.locator("#coin-count").textContent();
const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}"), KEY);

async function enterSalon(page: Page): Promise<void> {
  await page.mouse.click(doorX, doorY);
  await expect(page.locator("#mirror")).toBeVisible({ timeout: ROOM_WAIT });
}

test("buys each new hair style once and keeps it after a reload", async ({
  page,
}) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto("./?view=overhead", { waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.locator("#outfit-button").click();
  await page.locator("#confirm-button").click();
  await page.locator("#town-button").click();
  await expect(page.locator("#viewport")).toHaveAttribute("data-pos", /\d/);
  await enterSalon(page);
  expect(await coins(page)).toBe("30");

  // The price shows first. A double click charges 2 coins once.
  await page.locator("#mirror-hairStyle-bob").click();
  await expect(page.locator("#mirror-note")).toHaveText("🪙 2");
  expect(await coins(page)).toBe("30");
  await page.locator("#mirror-confirm").dblclick();
  expect(await coins(page)).toBe("28");
  expect(await saved(page)).toMatchObject({
    coins: 28,
    hairStyles: ["ponytail", "bob"],
    look: { hairStyle: "bob" },
  });

  // Buy the other four styles. Each one costs 2 coins.
  for (const style of NEW_STYLES.slice(1)) {
    await page.locator(`#mirror-hairStyle-${style}`).click();
    await page.locator("#mirror-confirm").click();
  }
  expect(await coins(page)).toBe("20");
  expect((await saved(page)).hairStyles).toEqual(["ponytail", ...NEW_STYLES]);

  // An owned style is free, and the balance stays after a reload.
  await page.locator("#mirror-hairStyle-ponytail").click();
  await expect(page.locator("#mirror-note")).toBeHidden();
  await page.locator("#mirror-confirm").click();
  expect(await coins(page)).toBe("20");
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  expect(await coins(page)).toBe("20");
  expect((await saved(page)).hairStyles).toHaveLength(6);
  expect(problems).toEqual([]);
});
