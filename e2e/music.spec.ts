import { ORIGIN } from "./origin";
import { ROOM_WAIT } from "./helpers";
import { expect, test, type Page } from "@playwright/test";
import * as THREE from "three";
import { TRIGGER_RADIUS, buildShops } from "../src/logic/shops";
import { TOWN } from "../src/logic/townMap";
import { createTownView } from "../src/render/townView";

interface AudioLog {
  contexts: number;
  starts: number;
  active: number;
  peak: number;
}

const WIDTH = 1280;
const HEIGHT = 720;

// An in-memory audio fake. It counts the loops that play at the same time.
async function installAudioFake(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const log = { contexts: 0, starts: 0, active: 0, peak: 0 };
    Object.assign(window, { audioLog: log });
    class FakeContext {
      destination = {};
      constructor() {
        log.contexts += 1;
      }
      createBuffer(_channels: number, length: number) {
        const data = new Float32Array(length);
        return { getChannelData: () => data };
      }
      createBufferSource() {
        let running = false;
        return {
          buffer: null,
          loop: false,
          connect() {},
          start() {
            running = true;
            log.starts += 1;
            log.active += 1;
            log.peak = Math.max(log.peak, log.active);
          },
          stop() {
            if (running) {
              running = false;
              log.active -= 1;
            }
          },
        };
      }
      resume() {
        return Promise.resolve();
      }
    }
    Object.assign(window, { AudioContext: FakeContext });
  });
}

const audio = (page: Page): Promise<AudioLog> =>
  page.evaluate(() => (window as never as { audioLog: AudioLog }).audioLog);

const overhead = createTownView(WIDTH, HEIGHT);
overhead.setOverhead(true);
overhead.camera.updateMatrixWorld();
function screenOf(p: { x: number; z: number }): [number, number] {
  const ndc = new THREE.Vector3(p.x, 0, p.z).project(overhead.camera);
  return [((ndc.x + 1) / 2) * WIDTH, ((1 - ndc.y) / 2) * HEIGHT];
}

// The character must stand away from the door. An exit blocks a direct re-entry.
async function walkAway(page: Page): Promise<void> {
  const [shop] = buildShops(TOWN);
  await page.mouse.click(...screenOf(TOWN.spawn));
  await expect
    .poll(
      async () => {
        const text = await page.locator("#viewport").getAttribute("data-pos");
        const [x, z] = (text ?? "0,0").split(",").map(Number);
        return Math.hypot(x! - shop!.exit.x, z! - shop!.exit.z);
      },
      { timeout: ROOM_WAIT },
    )
    .toBeGreaterThan(TRIGGER_RADIUS * 3);
}

async function walkIntoShop(page: Page): Promise<void> {
  const [shop] = buildShops(TOWN);
  await page.mouse.click(...screenOf(shop!.exit));
  await expect(page.locator("#room-screen")).toBeVisible({
    timeout: ROOM_WAIT,
  });
}

test("plays one music loop, keeps mute across a reload and across rooms", async ({
  page,
}) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => {
    if (!request.url().startsWith(ORIGIN)) {
      problems.push(`outside request: ${request.url()}`);
    }
  });
  await installAudioFake(page);
  await page.goto("./?view=overhead", { waitUntil: "networkidle" });
  const mute = page.locator("#mute-button");

  // Silent before the first input. The button is on the title screen.
  await expect(page.locator("#title-screen")).toBeVisible();
  await expect(mute).toBeVisible();
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  expect(await audio(page)).toMatchObject({ contexts: 0, starts: 0 });

  // The first input starts the loop. Screen changes keep the same loop.
  await page.locator("#start-button").click();
  expect(await audio(page)).toMatchObject({ starts: 1, active: 1 });
  await expect(page.locator("#creator-screen")).toBeVisible();
  await expect(mute).toBeVisible();
  await page.locator("#outfit-button").click();
  await expect(page.locator("#outfit-screen")).toBeVisible();
  await expect(mute).toBeVisible();
  await page.locator("#confirm-button").click();
  await expect(page.locator("#confirmed-screen")).toBeVisible();
  await expect(mute).toBeVisible();
  await page.locator("#town-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  await expect(mute).toBeVisible();
  expect(await audio(page)).toMatchObject({ starts: 1, active: 1, peak: 1 });

  // Mute stops the loop and the browser keeps the setting.
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await expect(mute).toHaveAccessibleName("Włącz muzykę");
  expect(await audio(page)).toMatchObject({ starts: 1, active: 0 });
  expect(
    await page.evaluate(() => localStorage.getItem("miasteczko.muted")),
  ).toBe("1");
  await page.screenshot({ path: "test-results/music-muted.png" });

  // After a reload the game stays silent on every screen and in each room.
  await page.reload({ waitUntil: "networkidle" });
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await page.locator("#start-button").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  await walkIntoShop(page);
  await expect(mute).toBeVisible();
  await page.locator("#room-exit").click();
  await expect(page.locator("#room-screen")).toBeHidden();
  await walkAway(page);
  expect(await audio(page)).toMatchObject({
    contexts: 0,
    starts: 0,
    active: 0,
  });

  // Unmute in the room. Enter the room again. One loop plays.
  await walkIntoShop(page);
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  expect(await audio(page)).toMatchObject({ starts: 1, active: 1, peak: 1 });
  await page.locator("#room-exit").click();
  await expect(page.locator("#town-screen")).toBeVisible();
  await walkAway(page);
  await walkIntoShop(page);
  await page.locator("#room-exit").click();
  await expect(page.locator("#room-screen")).toBeHidden();
  expect(await audio(page)).toMatchObject({ starts: 1, active: 1, peak: 1 });
  expect(
    await page.evaluate(() => localStorage.getItem("miasteczko.muted")),
  ).toBe("0");
  expect(problems).toEqual([]);
});
