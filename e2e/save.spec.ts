import { expect, test, type Page, type Request } from "@playwright/test";
import { TOWN } from "../src/logic/townMap";

const KEY = "miasteczko.save";
const ORIGIN = "http://127.0.0.1:4173/miasteczko/";

// Records each request. The save must stay in the browser.
function watch(page: Page): { requests: Request[]; errors: string[] } {
  const seen = { requests: [] as Request[], errors: [] as string[] };
  page.on("request", (request) => seen.requests.push(request));
  page.on("pageerror", (error) => seen.errors.push(error.message));
  return seen;
}

async function confirmCharacter(page: Page): Promise<void> {
  await page.locator("#start-button").click();
  await page.locator("#choice-hairStyle-braids").click();
  await page.locator("#outfit-button").click();
  await page.locator("#choice-outfit-dress").click();
  await page.locator("#confirm-button").click();
}

async function stored(page: Page): Promise<string | null> {
  return page.evaluate((key) => localStorage.getItem(key), KEY);
}

function expectNoSaveData(requests: Request[]): void {
  for (const request of requests) {
    expect(request.url().startsWith(ORIGIN)).toBe(true);
    expect(request.method()).toBe("GET");
    expect(request.postData()).toBeNull();
    expect(request.url()).not.toMatch(/save|coins|braids|star/i);
  }
}

test("gives 30 coins once, saves the character and restores it after two reloads", async ({
  page,
}) => {
  const seen = watch(page);
  await page.goto("./", { waitUntil: "networkidle" });
  await confirmCharacter(page);
  await expect(page.locator("#coin-balance")).toHaveText("🪙30");
  await expect(page.locator("#save-warning")).toBeHidden();
  await page.screenshot({ path: "test-results/save-confirmed.png" });
  const written = await stored(page);
  expect(JSON.parse(written ?? "{}")).toMatchObject({
    version: 2,
    parcels: [],
    coins: 30,
    hairStyles: ["braids"],
    outfits: ["sweater", "sports", "dress", "overalls"],
    look: { hairStyle: "braids", outfit: "dress" },
  });
  expect(written!.length).toBeLessThan(64 * 1024);

  for (let reload = 0; reload < 2; reload += 1) {
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("#coin-balance")).toBeHidden();
    await page.locator("#start-button").click();
    await expect(page.locator("#town-screen")).toBeVisible();
    await expect(page.locator("#coin-balance")).toHaveText("🪙30");
    await expect(page.locator("#viewport")).toHaveAttribute(
      "data-pos",
      `${TOWN.spawn.x.toFixed(1)},${TOWN.spawn.z.toFixed(1)}`,
    );
    await expect(page.locator("#town-back")).toBeVisible();
    expect(await stored(page)).toBe(written);
  }
  await page.screenshot({ path: "test-results/save-restored.png" });
  expect(seen.errors).toEqual([]);
  expectNoSaveData(seen.requests);
});

test("keeps an unreadable save until the player confirms a reset", async ({
  page,
}) => {
  const seen = watch(page);
  await page.goto("./", { waitUntil: "networkidle" });
  await page.evaluate((key) => localStorage.setItem(key, "{oops"), KEY);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("#save-warning")).toBeVisible();
  await page.screenshot({ path: "test-results/save-unreadable.png" });
  // The player plays in memory. The record stays.
  await confirmCharacter(page);
  await expect(page.locator("#coin-balance")).toHaveText("🪙30");
  expect(await stored(page)).toBe("{oops");
  await page.reload({ waitUntil: "networkidle" });
  expect(await stored(page)).toBe("{oops");
  await page.locator("#reset-button").click();
  expect(await stored(page)).toBe("{oops");
  await expect(page.locator("#reset-button")).toHaveAccessibleName("Na pewno?");
  await page.locator("#reset-button").click();
  await expect(page.locator("#save-warning")).toBeHidden();
  expect(await stored(page)).toBeNull();
  await confirmCharacter(page);
  expect(JSON.parse((await stored(page)) ?? "{}")).toMatchObject({ coins: 30 });
  expect(seen.errors).toEqual([]);
  expectNoSaveData(seen.requests);
});

test("shows a warning and plays in memory when the storage is full", async ({
  page,
}) => {
  const seen = watch(page);
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await page.goto("./", { waitUntil: "networkidle" });
  await confirmCharacter(page);
  await expect(page.locator("#save-warning")).toBeVisible();
  await expect(page.locator("#coin-balance")).toHaveText("🪙30");
  await page.locator("#town-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  await page.screenshot({ path: "test-results/save-full.png" });
  expect(await stored(page)).toBeNull();
  expect(seen.errors).toEqual([]);
  expectNoSaveData(seen.requests);
});
