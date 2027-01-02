import { expect, it, vi } from "vitest";
import type { Camera, Scene } from "three";
import { TOWN } from "./logic/townMap";
import { buildShops } from "./logic/shops";
import type { TownView } from "./render/townView";
import { STRINGS } from "./strings";

// Use the real input handlers and camera. Only the WebGL device is absent.
const setPixelRatio = vi.fn();
vi.mock("three", async (load) => ({
  ...(await load<typeof import("three")>()),
  WebGLRenderer: class {
    domElement = document.createElement("canvas");
    setPixelRatio = setPixelRatio;
    setSize = vi.fn();
    render(_scene: Scene, camera: Camera) {
      camera.updateMatrixWorld();
    }
  },
}));

// Keep the town view that main.ts makes. The test moves its walker.
let made: TownView | undefined;
vi.mock("./render/townView", async (load) => {
  const real = await load<typeof import("./render/townView")>();
  return {
    ...real,
    createTownView: (...args: Parameters<typeof real.createTownView>) =>
      (made = real.createTownView(...args)),
  };
});

it("starts each town visit on the square and sends input to the active scene", async () => {
  document.body.innerHTML = '<div id="viewport"></div><main id="app"></main>';
  const viewport = document.getElementById("viewport")!;
  const frames = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 1280, 720),
  );
  const frame = (time: number) => frames.mock.lastCall![0](time);
  const click = (selector: string) =>
    document.querySelector<HTMLElement>(selector)!.click();
  const key = (type: string, key: string) =>
    document.dispatchEvent(new KeyboardEvent(type, { key }));
  const position = () => viewport.dataset["pos"];
  const square = `${TOWN.spawn.x.toFixed(1)},${TOWN.spawn.z.toFixed(1)}`;

  await import("./main");
  click("#start-button");
  click(".choice-skin");
  key("keydown", "ArrowRight");
  frame(100);
  expect(viewport.dataset["yaw"]).not.toBe("0");
  click("#outfit-button");
  click("#choice-outfit-overalls");
  click("#confirm-button");
  frame(150);
  expect(made).toBeUndefined();
  click("#town-button");
  window.dispatchEvent(new Event("resize"));
  frame(200);
  expect(position()).toBe(square);
  expect(made!.character.getObjectByName("outfit")?.userData["style"]).toBe(
    "overalls",
  );
  expect(viewport.getAttribute("aria-label")).toBe(STRINGS.townSceneLabel);
  key("keydown", "ArrowUp");
  frame(300);
  expect(position()).not.toBe(square);
  window.dispatchEvent(new Event("blur"));
  const stopped = position();
  frame(400);
  expect(position()).toBe(stopped);
  key("keyup", "ArrowUp");
  viewport.dispatchEvent(
    new MouseEvent("pointerdown", { clientX: 640, clientY: 330 }),
  );
  frame(500);
  expect(position()).not.toBe(stopped);
  // A walk into a shop door opens its room and stops the town.
  const shop = buildShops(TOWN)[0]!;
  Object.assign(made!.walker, { x: shop.exit.x, z: shop.exit.z });
  frame(550);
  expect(document.getElementById("room-screen")?.hidden).toBe(false);
  expect(viewport.getAttribute("aria-label")).toBe(STRINGS.roomSceneLabel);
  const inRoom = position();
  key("keydown", "ArrowUp");
  viewport.dispatchEvent(
    new MouseEvent("pointerdown", { clientX: 640, clientY: 330 }),
  );
  frame(560);
  expect(position()).toBe(inRoom);
  key("keyup", "ArrowUp");
  click("#room-exit");
  frame(570);
  expect(document.getElementById("town-screen")?.hidden).toBe(false);
  expect(viewport.getAttribute("aria-label")).toBe(STRINGS.townSceneLabel);
  // The character stands outside the same door.
  expect(position()).toBe(
    `${shop.exit.x.toFixed(1)},${shop.exit.z.toFixed(1)}`,
  );
  frame(580);
  expect(document.getElementById("room-screen")?.hidden).toBe(true);
  click("#town-back");
  frame(600);
  expect(viewport.getAttribute("aria-label")).toBe(STRINGS.sceneLabel);
  click("#town-button");
  frame(700);
  expect(position()).toBe(square);
  // Keep full detail at 60 FPS. Reduce the load only after a slow turn.
  key("keydown", "ArrowLeft");
  for (let i = 1; i <= 32; i++) frame(700 + i * 16);
  expect(setPixelRatio).toHaveBeenCalledTimes(1);
  for (let i = 1; i <= 64; i++) frame(1212 + i * 80);
  expect(setPixelRatio).toHaveBeenLastCalledWith(0.5);
  key("keyup", "ArrowLeft");
  frame(6400);
  expect(setPixelRatio).toHaveBeenLastCalledWith(1);
  vi.restoreAllMocks();
});
