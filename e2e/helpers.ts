import { expect, type Page } from "@playwright/test";

// Makes a character, opens the town and collects page problems.
export async function openTown(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => {
    if (!request.url().startsWith("http://127.0.0.1:4173/miasteczko/")) {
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

// The number of frames that the game has drawn. It does not depend on CI speed.
export async function frames(page: Page): Promise<number> {
  return Number(await page.locator("#viewport").getAttribute("data-frame"));
}
