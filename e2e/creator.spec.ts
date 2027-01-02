import {
  expect,
  test,
  type JSHandle,
  type Locator,
  type Page,
} from "@playwright/test";

const MIN_CONTROL = 48;

async function expectBigAndVisible(locator: Locator): Promise<void> {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(MIN_CONTROL);
  expect(box!.height).toBeGreaterThanOrEqual(MIN_CONTROL);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
  expect(box!.y + box!.height).toBeLessThanOrEqual(720);
}

async function waitForYaw(page: Page, degrees: number): Promise<void> {
  await expect(page.locator("#viewport")).toHaveAttribute(
    "data-yaw",
    String(degrees),
  );
}

// Reads the canvas pixels. The data stays in the browser to keep the test fast.
async function grabPixels(page: Page): Promise<JSHandle<Uint8ClampedArray>> {
  // Wait for two frames. The last choice must be drawn before the read.
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
  return page.locator("#viewport canvas").evaluateHandle((el) => {
    const source = el as HTMLCanvasElement;
    const copy = document.createElement("canvas");
    copy.width = source.width;
    copy.height = source.height;
    const ctx = copy.getContext("2d")!;
    ctx.drawImage(source, 0, 0);
    return ctx.getImageData(0, 0, copy.width, copy.height).data;
  });
}

// Returns the share of pixels that differ between two canvas reads.
async function differingShare(
  page: Page,
  front: JSHandle<Uint8ClampedArray>,
  back: JSHandle<Uint8ClampedArray>,
): Promise<number> {
  return page.evaluate(
    ({ a, b }) => {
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
    },
    { a: front, b: back },
  );
}

test("opens the creator and turns the 3D character to the back", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("./", { waitUntil: "networkidle" });

  await expect(page.locator("#title")).toHaveText("Miasteczko");
  await expectBigAndVisible(page.locator("#title"));
  await expectBigAndVisible(page.locator("#start-button"));
  await page.screenshot({ path: "test-results/title-screen.png" });

  await page.locator("#start-button").click();
  await expect(page.locator("#creator-screen")).toBeVisible();
  await expect(page.locator("#title-screen")).toBeHidden();
  for (const id of ["turn-left", "turn-right", "back-button"]) {
    await expectBigAndVisible(page.locator(`#${id}`));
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
  expect(await differingShare(page, front, back)).toBeGreaterThan(0.005);

  await page.keyboard.press("ArrowLeft");
  await waitForYaw(page, 135);
  await page.locator("#back-button").click();
  await expect(page.locator("#title-screen")).toBeVisible();
  expect(pageErrors).toEqual([]);

  // The game must load files from its own site only.
  const origin = new URL(page.url()).origin;
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.filter((url) => new URL(url).origin !== origin)).toEqual([]);
});

const DEFAULT_CHOICES: Record<string, string> = {
  name: "star",
  skin: "light",
  eyes: "round",
  hairStyle: "ponytail",
  hairColor: "pink",
};

// Checks the chosen options. A group that is not listed keeps its default.
async function expectChosen(page: Page, ids: string[]): Promise<void> {
  const chosen = { ...DEFAULT_CHOICES };
  for (const id of ids) {
    const [, group, option] = id.split("-") as [string, string, string];
    chosen[group] = option;
  }
  const all = Object.entries(chosen).map(
    ([group, option]) => `choice-${group}-${option}`,
  );
  for (const id of all) {
    await expect(page.locator(`#${id}`)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // The check mark shows the choice without color.
    await expect(page.locator(`#${id} .mark`)).toBeVisible();
  }
  await expect(
    page.locator("#creator-screen .choice[aria-pressed='true']"),
  ).toHaveCount(all.length);
  await expect(page.locator(".mark:visible")).toHaveCount(all.length);
}

test("changes the name, skin tone and eyes and keeps them after a turn", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("./", { waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await waitForYaw(page, 0);

  await expect(page.locator(".choice-name")).toHaveCount(6);
  await expect(page.locator(".choice-skin")).toHaveCount(4);
  await expect(page.locator(".choice-eyes")).toHaveCount(3);
  await expect(page.locator("input, textarea")).toHaveCount(0);
  for (const button of await page.locator("#creator-screen .choice").all()) {
    await expectBigAndVisible(button);
  }
  await expectChosen(page, [
    "choice-name-star",
    "choice-skin-light",
    "choice-eyes-round",
  ]);

  const start = await grabPixels(page);
  await page.locator("#choice-eyes-happy").click();
  await expectChosen(page, [
    "choice-name-star",
    "choice-skin-light",
    "choice-eyes-happy",
  ]);
  await page.screenshot({ path: "test-results/creator-eyes-happy.png" });
  const happy = await grabPixels(page);
  // New eyes are a small part of the picture. They must still change it.
  expect(await differingShare(page, start, happy)).toBeGreaterThan(0.0005);

  await page.locator("#choice-skin-deep").click();
  await page.locator("#choice-name-cloud").click();
  const deep = await grabPixels(page);
  expect(await differingShare(page, happy, deep)).toBeGreaterThan(0.005);
  await expectChosen(page, [
    "choice-name-cloud",
    "choice-skin-deep",
    "choice-eyes-happy",
  ]);

  // Turn to the back and return to the front.
  for (let i = 0; i < 8; i += 1) {
    await page.locator("#turn-right").click();
  }
  await waitForYaw(page, 0);
  await page.screenshot({ path: "test-results/creator-after-turn.png" });
  await expectChosen(page, [
    "choice-name-cloud",
    "choice-skin-deep",
    "choice-eyes-happy",
  ]);
  await expect(page.locator("#choice-name-cloud")).toContainText("Chmurka");
  const again = await grabPixels(page);
  expect(await differingShare(page, deep, again)).toBeLessThan(0.0005);
  expect(pageErrors).toEqual([]);
});

async function openCreator(page: Page): Promise<void> {
  await page.goto("./", { waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await waitForYaw(page, 0);
}

test("tries four outfits, goes back, changes the eyes and confirms all six choices", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openCreator(page);
  const choices = [
    "choice-name-cloud",
    "choice-skin-warm",
    "choice-hairStyle-buns",
    "choice-hairColor-black",
  ];
  for (const id of choices) await page.locator(`#${id}`).click();
  await expectBigAndVisible(page.locator("#outfit-button"));
  await page.locator("#outfit-button").click();
  await expect(page.locator("#outfit-screen .choice-outfit")).toHaveCount(4);
  await expect(page.locator("#outfit-screen")).not.toContainText(
    /\d|zł|monet/i,
  );
  const pictures: JSHandle<Uint8ClampedArray>[] = [];
  for (const id of ["sweater", "sports", "dress", "overalls"]) {
    const button = page.locator(`#choice-outfit-${id}`);
    await expectBigAndVisible(button);
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(button.locator(".mark")).toBeVisible();
    const pixels = await grabPixels(page);
    for (const other of pictures) {
      expect(await differingShare(page, pixels, other)).toBeGreaterThan(0.005);
    }
    pictures.push(pixels);
    await page.screenshot({ path: `test-results/outfit-${id}.png` });
  }

  await page.locator("#outfit-back").click();
  await expectChosen(page, choices);
  await page.locator("#choice-eyes-happy").click();
  await expectChosen(page, [...choices, "choice-eyes-happy"]);
  await page.locator("#outfit-button").click();
  await expect(page.locator("#choice-outfit-overalls .mark")).toBeVisible();
  const preview = await grabPixels(page);
  await expectBigAndVisible(page.locator("#confirm-button"));
  await page.locator("#confirm-button").click();
  const confirmed = page.locator("#confirmed-screen");
  await expect(confirmed).toBeVisible();
  await expect(confirmed).toHaveAccessibleName(
    "Chmurka, Złota skóra, Wesołe oczy, Dwa koczki, Czarne włosy, Ogrodniczki",
  );
  await expect(page.locator("#confirm-button")).toBeHidden();
  await expect(page.locator("#town-screen")).toBeHidden();
  expect(await differingShare(page, preview, await grabPixels(page))).toBe(0);
  await page.screenshot({ path: "test-results/confirmed.png" });
  expect(errors).toEqual([]);
});

// The controls of two screens can share one position. A child can click twice.
test("a double click moves one screen only and does not confirm", async ({
  page,
}) => {
  await openCreator(page);
  await page.locator("#outfit-button").dblclick();
  await expect(page.locator("#outfit-screen")).toBeVisible();
  await page.locator("#outfit-back").dblclick();
  await expect(page.locator("#creator-screen")).toBeVisible();
  await page.locator("#outfit-button").click();
  // Separate the next double click from the click at the same position.
  await page.locator("#choice-outfit-dress").click();
  await page.locator("#confirm-button").dblclick();
  await expect(page.locator("#confirmed-screen")).toBeVisible();
});

// Turns the model half a circle with four steps.
async function turnAround(page: Page, degrees: number): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await page.locator("#turn-right").click();
  }
  await waitForYaw(page, degrees);
}

test("offers six hair styles and eight hair colors as large icons", async ({
  page,
}) => {
  await openCreator(page);
  await expect(page.locator("#creator-screen .choice-hairStyle")).toHaveCount(
    6,
  );
  await expect(page.locator("#creator-screen .choice-hairColor")).toHaveCount(
    8,
  );
  const buttons = page.locator(
    "#creator-screen .choice-hairStyle, #creator-screen .choice-hairColor",
  );
  for (const button of await buttons.all()) {
    await expectBigAndVisible(button);
  }
  await expectChosen(page, []);
  // The creator must not show prices or coins.
  await expect(page.locator("#creator-screen")).not.toContainText(
    /\d|zł|monet/i,
  );
});

// The ponytail is the start style. Each other style must differ from it.
for (const style of ["bob", "waves", "buns", "braids", "curls"]) {
  test(`shows the hair style ${style} from the front and the back`, async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await openCreator(page);
    const startFront = await grabPixels(page);
    await turnAround(page, 180);
    const startBack = await grabPixels(page);
    await turnAround(page, 0);

    await page.locator(`#choice-hairStyle-${style}`).click();
    await expectChosen(page, [`choice-hairStyle-${style}`]);
    const front = await grabPixels(page);
    await page.screenshot({ path: `test-results/hair-${style}-front.png` });
    expect(await differingShare(page, startFront, front)).toBeGreaterThan(
      0.002,
    );
    await turnAround(page, 180);
    const back = await grabPixels(page);
    await page.screenshot({ path: `test-results/hair-${style}-back.png` });
    expect(await differingShare(page, startBack, back)).toBeGreaterThan(0.002);
    expect(pageErrors).toEqual([]);
  });
}

test("changes the hair color and keeps the style and the face", async ({
  page,
}) => {
  await openCreator(page);
  await page.locator("#choice-hairStyle-curls").click();
  await page.locator("#choice-skin-warm").click();
  await page.locator("#choice-eyes-sparkle").click();
  await page.locator("#choice-name-cloud").click();
  const before = await grabPixels(page);
  await page.locator("#choice-hairColor-blue").click();
  await page.screenshot({ path: "test-results/hair-curls-blue.png" });
  expect(
    await differingShare(page, before, await grabPixels(page)),
  ).toBeGreaterThan(0.005);
  await expectChosen(page, [
    "choice-hairStyle-curls",
    "choice-hairColor-blue",
    "choice-skin-warm",
    "choice-eyes-sparkle",
    "choice-name-cloud",
  ]);
});

test("does not stack hair models after repeated changes", async ({ page }) => {
  await openCreator(page);
  await page.locator("#choice-hairStyle-braids").click();
  const braids = await grabPixels(page);
  const styles = ["bob", "waves", "buns", "curls", "ponytail", "braids"];
  const colors = ["red", "mint", "black", "purple", "blonde", "pink"];
  for (let round = 0; round < 3; round += 1) {
    for (const [i, style] of styles.entries()) {
      await page.locator(`#choice-hairStyle-${style}`).click();
      await page.locator(`#choice-hairColor-${colors[i]}`).click();
    }
  }
  // The same choices must give the same picture as before.
  expect(
    await differingShare(page, braids, await grabPixels(page)),
  ).toBeLessThan(0.0005);
});
