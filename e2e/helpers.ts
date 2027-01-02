import { ORIGIN } from "./origin";
import { expect, type Page } from "@playwright/test";

// Waits for game state. The game draws few frames on a slow runner, and state
// follows the frames. Use these names. Do not type a number in a test wait: the
// lint rule in eslint.config.js rejects it.
export const WALK_WAIT = 60_000;
export const ROOM_WAIT = 45_000;
export const OBSTACLE_WAIT = 120_000;
export const OBSTACLE_TEST_TIME = OBSTACLE_WAIT + 30_000;
// The full MVP path walks to two shops and buys twelve items.
export const MVP_TEST_TIME = OBSTACLE_TEST_TIME * 2;

// Makes a character, opens the town and collects page problems.
export async function openTown(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => {
    if (!request.url().startsWith(ORIGIN)) {
      problems.push(`outside request: ${request.url()}`);
    }
  });
  await page.goto("./", { waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.locator("#outfit-button").click();
  await page.locator("#confirm-button").click();
  await page.locator("#town-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  // The game writes the position at the first town frame. A slow frame can come
  // after the screen is visible. Without a position, a test reads (0, 0).
  await expect(page.locator("#viewport")).toHaveAttribute("data-pos", /\d/);
  return problems;
}

async function pair(
  page: Page,
  name: string,
): Promise<[number, number] | null> {
  const text = await page.locator("#viewport").getAttribute(`data-${name}`);
  if (!text) {
    return null;
  }
  const [x, z] = text.split(",").map(Number);
  return [x ?? 0, z ?? 0];
}

// The character position on the map. The game writes it at each frame.
export async function position(page: Page): Promise<[number, number]> {
  return (await pair(page, "pos")) ?? [0, 0];
}

// The end of the click route, or null when the character does not walk to a click.
export function target(page: Page): Promise<[number, number] | null> {
  return pair(page, "target");
}

export async function heading(page: Page): Promise<number> {
  return Number(await page.locator("#viewport").getAttribute("data-heading"));
}

// The size of the leg swing. It is zero when the character stands.
export async function swing(page: Page): Promise<number> {
  return Number(await page.locator("#viewport").getAttribute("data-swing"));
}

// The number of frames that the game has drawn. It does not depend on CI speed.
export async function frames(page: Page): Promise<number> {
  return Number(await page.locator("#viewport").getAttribute("data-frame"));
}
