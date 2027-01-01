import { expect, test, type Locator, type Page } from "@playwright/test";

const MIN_CONTROL = 48;

async function expectBigAndVisible(
  page: Page,
  locator: Locator,
): Promise<void> {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(MIN_CONTROL);
  expect(box!.height).toBeGreaterThanOrEqual(MIN_CONTROL);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
  expect(box!.y + box!.height).toBeLessThanOrEqual(720);
  void page;
}

async function waitForYaw(page: Page, degrees: number): Promise<void> {
  await expect(page.locator("#viewport")).toHaveAttribute(
    "data-yaw",
    String(degrees),
  );
}

// Counts how many sampled pixels differ between two PNG-decoded canvas reads.
async function grabPixels(page: Page): Promise<number[]> {
  return page.locator("#viewport canvas").evaluate((el) => {
    const source = el as HTMLCanvasElement;
    const copy = document.createElement("canvas");
    copy.width = source.width;
    copy.height = source.height;
    const ctx = copy.getContext("2d")!;
    ctx.drawImage(source, 0, 0);
    return Array.from(ctx.getImageData(0, 0, copy.width, copy.height).data);
  });
}

function differingShare(a: number[], b: number[]): number {
  let different = 0;
  for (let i = 0; i < a.length; i += 4) {
    const delta =
      Math.abs(a[i]! - b[i]!) +
      Math.abs(a[i + 1]! - b[i + 1]!) +
      Math.abs(a[i + 2]! - b[i + 2]!);
    if (delta > 24) {
      different += 1;
    }
  }
  return different / (a.length / 4);
}

test("opens the creator and turns the 3D character to the back", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("./", { waitUntil: "networkidle" });

  await expect(page.locator("#title")).toHaveText("Miasteczko");
  await expectBigAndVisible(page, page.locator("#title"));
  await expectBigAndVisible(page, page.locator("#start-button"));
  await page.screenshot({ path: "test-results/title-screen.png" });

  await page.locator("#start-button").click();
  await expect(page.locator("#creator-screen")).toBeVisible();
  await expect(page.locator("#title-screen")).toBeHidden();
  for (const id of ["turn-left", "turn-right", "back-button"]) {
    await expectBigAndVisible(page, page.locator(`#${id}`));
  }

  await waitForYaw(page, 0);
  const front = await grabPixels(page);
  await page.screenshot({ path: "test-results/creator-front.png" });

  for (let i = 0; i < 4; i += 1) {
    await page.locator("#turn-right").click();
  }
  await waitForYaw(page, 180);
  const back = await grabPixels(page);
  await page.screenshot({ path: "test-results/creator-back.png" });

  // The front and back of a 3D model must render differently.
  expect(differingShare(front, back)).toBeGreaterThan(0.005);

  await page.keyboard.press("ArrowLeft");
  await waitForYaw(page, 135);
  await page.locator("#back-button").click();
  await expect(page.locator("#title-screen")).toBeVisible();
  expect(pageErrors).toEqual([]);
});
