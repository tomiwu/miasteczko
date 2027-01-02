import { ROOM_WAIT, position } from "./helpers";
import { expect, test, type Page } from "@playwright/test";
import * as THREE from "three";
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
const salon = buildShops(TOWN).find((shop) => shop.id === "salon")!;
const [doorX, doorY] = (() => {
  const ndc = new THREE.Vector3(salon.exit.x, 0, salon.exit.z).project(
    overhead.camera,
  );
  return [((ndc.x + 1) / 2) * WIDTH, ((1 - ndc.y) / 2) * HEIGHT] as const;
})();

const hair = (page: Page) =>
  page.locator("#viewport").getAttribute("data-hair");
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
        return Math.hypot(x - salon.exit.x, z - salon.exit.z);
      },
      { timeout: ROOM_WAIT },
    )
    .toBeGreaterThan(TRIGGER_RADIUS * 3);
}

async function enterSalon(page: Page): Promise<void> {
  await page.mouse.click(doorX, doorY);
  await expect(page.locator("#room-screen")).toBeVisible({
    timeout: ROOM_WAIT,
  });
  await expect(page.locator("#mirror")).toBeVisible();
  await expect(page.locator("#viewport")).toHaveAttribute(
    "aria-label",
    "Lustro w salonie",
  );
}

test("tries hair in the mirror, cancels, exits and confirms a free change", async ({
  page,
}, testInfo) => {
  // The overhead view lets the test click the door.
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto("./?view=overhead", { waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.locator("#outfit-button").click();
  await page.locator("#confirm-button").click();
  await page.locator("#town-button").click();
  await expect(page.locator("#viewport")).toHaveAttribute("data-pos", /\d/);
  const townHair = await hair(page);
  expect(townHair).toBe("ponytail,pink");
  const shot = () => page.locator("#viewport").screenshot();
  const attach = async (name: string, body: Buffer) =>
    testInfo.attach(name, { body, contentType: "image/png" });
  const townShot = await shot();
  await attach("town-character", townShot);
  await page.screenshot({ path: "test-results/mirror-town.png" });

  // The mirror shows the current hair first. The price shows before a confirm.
  await enterSalon(page);
  expect(await hair(page)).toBe(townHair);
  const first = await shot();
  await attach("mirror-current", first);
  await expect(page.locator("#mirror-hairStyle-ponytail")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#mirror-confirm")).toBeDisabled();
  await page.locator("#mirror-hairStyle-bob").click();
  await expect(page.locator("#mirror-hairStyle-bob .price")).toHaveText("🪙 2");
  await expect(page.locator("#mirror-hairStyle-ponytail .price")).toBeHidden();
  await expect(page.locator("#mirror-note")).toHaveText("🪙 2");
  await expect(page.locator("#mirror-confirm")).toBeEnabled();
  expect(await hair(page)).toBe("bob,pink");

  // A preview is free. Cancel brings back the saved hair and the same picture.
  await page.locator("#mirror-hairColor-mint").click();
  await expect.poll(async () => (await shot()).equals(first)).toBe(false);
  await attach("mirror-preview", await shot());
  await page.screenshot({ path: "test-results/mirror-preview.png" });
  await page.locator("#mirror-cancel").click();
  expect(await hair(page)).toBe(townHair);
  await expect(page.locator("#mirror-note")).toBeHidden();
  expect(await coins(page)).toBe("30");
  expect((await saved(page)).look.hairColor).toBe("pink");

  // An exit drops an unfinished preview.
  await page.locator("#mirror-hairColor-blue").click();
  await page.locator("#room-exit").click();
  await expect(page.locator("#room-screen")).toBeHidden();
  expect(await hair(page)).toBe(townHair);
  expect(await coins(page)).toBe("30");
  expect((await saved(page)).look.hairColor).toBe("pink");

  // A color change on the owned style is free. The town and the save keep it.
  await walkBack(page);
  await enterSalon(page);
  await page.locator("#mirror-hairColor-red").click();
  await expect(page.locator("#mirror-confirm")).toBeEnabled();
  await page.locator("#mirror-confirm").click();
  await expect(page.locator("#mirror-confirm")).toBeDisabled();
  expect(await hair(page)).toBe("ponytail,red");
  expect(await saved(page)).toMatchObject({
    coins: 30,
    look: { hairStyle: "ponytail", hairColor: "red" },
  });
  await attach("mirror-confirmed", await shot());
  await page.locator("#room-exit").click();
  await expect(page.locator("#room-screen")).toBeHidden();
  expect(await hair(page)).toBe("ponytail,red");
  expect(await coins(page)).toBe("30");

  // The new hair stays after a reload. The mirror shows the same hair.
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  await expect(page.locator("#viewport")).toHaveAttribute(
    "data-hair",
    "ponytail,red",
  );
  expect(await coins(page)).toBe("30");
  await enterSalon(page);
  expect(await hair(page)).toBe("ponytail,red");
  await expect(page.locator("#mirror-hairColor-red")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(problems).toEqual([]);
});
