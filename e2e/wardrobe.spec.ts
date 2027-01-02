import { ROOM_WAIT, position } from "./helpers";
import { expect, test, type Page } from "@playwright/test";
import * as THREE from "three";
import { SHOP_OUTFITS } from "../src/choices";
import { TRIGGER_RADIUS, buildShops } from "../src/logic/shops";
import { TOWN } from "../src/logic/townMap";
import { createTownView } from "../src/render/townView";

const WIDTH = 1280;
const HEIGHT = 720;
const KEY = "miasteczko.save";

// Converts a ground point to a screen position in the overhead view.
const overhead = createTownView(WIDTH, HEIGHT);
overhead.setOverhead(true);
overhead.camera.updateMatrixWorld();
const shop = buildShops(TOWN).find(({ id }) => id === "clothes")!;
const [doorX, doorY] = (() => {
  const ndc = new THREE.Vector3(shop.exit.x, 0, shop.exit.z).project(
    overhead.camera,
  );
  return [((ndc.x + 1) / 2) * WIDTH, ((1 - ndc.y) / 2) * HEIGHT] as const;
})();

const outfit = (page: Page) =>
  page.locator("#viewport").getAttribute("data-outfit");
const coins = (page: Page) => page.locator("#coin-count").textContent();
const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}"), KEY);

// The exit locks the door. Walk away and come back to open it again.
async function walkBack(page: Page): Promise<void> {
  const ndc = new THREE.Vector3(TOWN.spawn.x, 0, TOWN.spawn.z).project(
    overhead.camera,
  );
  await page.mouse.click(((ndc.x + 1) / 2) * WIDTH, ((1 - ndc.y) / 2) * HEIGHT);
  await expect
    .poll(
      async () => {
        const [x, z] = await position(page);
        return Math.hypot(x - shop.exit.x, z - shop.exit.z);
      },
      { timeout: ROOM_WAIT },
    )
    .toBeGreaterThan(TRIGGER_RADIUS * 3);
}

async function enterShop(page: Page): Promise<void> {
  await page.mouse.click(doorX, doorY);
  await expect(page.locator("#wardrobe")).toBeVisible({ timeout: ROOM_WAIT });
  await expect(page.locator("#viewport")).toHaveAttribute(
    "aria-label",
    "Przymierzalnia w sklepie",
  );
}

test("tries eight outfits for free, wears an owned one and keeps it after a reload", async ({
  page,
}, testInfo) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  // The overhead view lets the test click the door.
  await page.goto("./?view=overhead", { waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.locator("#outfit-button").click();
  await page.locator("#confirm-button").click();
  await page.locator("#town-button").click();
  await expect(page.locator("#viewport")).toHaveAttribute("data-pos", /\d/);
  expect(await outfit(page)).toBe("sweater");

  // The shop shows four owned outfits and four outfits for 4 coins.
  await enterShop(page);
  const shot = () => page.locator("#viewport").screenshot();
  await expect(page.locator("#wardrobe .choice")).toHaveCount(8);
  await expect(page.locator("#wardrobe .price")).toHaveText([
    "♥",
    "♥",
    "♥",
    "♥",
    "🪙 4",
    "🪙 4",
    "🪙 4",
    "🪙 4",
  ]);
  await expect(page.locator("#wardrobe-confirm")).toBeDisabled();

  // Each preview is free. Each one draws a different picture.
  const pictures: Buffer[] = [];
  for (const { id } of SHOP_OUTFITS) {
    await page.locator(`#wardrobe-outfit-${id}`).click();
    expect(await outfit(page)).toBe(id);
    expect(await coins(page)).toBe("30");
    // The game draws the new look at the next frame.
    await expect
      .poll(async () => {
        const next = await shot();
        return pictures.every((old) => !old.equals(next));
      })
      .toBe(true);
    pictures.push(await shot());
  }
  expect(pictures).toHaveLength(8);
  expect((await saved(page)).look.outfit).toBe("sweater");

  // An outfit for sale stays a preview. The shop view is a screenshot.
  await page.locator("#wardrobe-outfit-plaid").click();
  await expect(page.locator("#wardrobe-note")).toContainText("🪙 4");
  await expect(page.locator("#wardrobe-confirm")).toBeDisabled();
  await testInfo.attach("wardrobe-preview", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  await page.screenshot({ path: "test-results/wardrobe-preview.png" });

  // A cancel and an exit drop the preview.
  await page.locator("#wardrobe-cancel").click();
  expect(await outfit(page)).toBe("sweater");
  await page.locator("#wardrobe-outfit-hoodie").click();
  await page.locator("#room-exit").click();
  await expect(page.locator("#room-screen")).toBeHidden();
  expect(await outfit(page)).toBe("sweater");
  expect((await saved(page)).look.outfit).toBe("sweater");
  expect(await coins(page)).toBe("30");

  // An owned outfit is free. The town and the save keep it.
  await walkBack(page);
  await enterShop(page);
  await page.locator("#wardrobe-outfit-overalls").click();
  await expect(page.locator("#wardrobe-confirm")).toBeEnabled();
  await page.locator("#wardrobe-confirm").click();
  await expect(page.locator("#wardrobe-confirm")).toBeDisabled();
  expect(await saved(page)).toMatchObject({
    coins: 30,
    look: { outfit: "overalls" },
  });
  await page.locator("#room-exit").click();
  await expect(page.locator("#room-screen")).toBeHidden();
  expect(await outfit(page)).toBe("overalls");

  // The outfit stays after a reload. The shop shows it as worn.
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  await expect(page.locator("#viewport")).toHaveAttribute(
    "data-outfit",
    "overalls",
  );
  expect(await coins(page)).toBe("30");
  await testInfo.attach("town-after-reload", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  await page.screenshot({ path: "test-results/wardrobe-town.png" });
  await enterShop(page);
  await expect(page.locator("#wardrobe-outfit-overalls")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(problems).toEqual([]);
});
