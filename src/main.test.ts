import { expect, it, vi } from "vitest";
import type { Camera, Scene } from "three";
import { TOWN } from "./logic/townMap";
import { STRINGS } from "./strings";

// Use the real input handlers and camera. Only the WebGL device is absent.
vi.mock("three", async (load) => ({
  ...(await load<typeof import("three")>()),
  WebGLRenderer: class {
    domElement = document.createElement("canvas");
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    render(_scene: Scene, camera: Camera) {
      camera.updateMatrixWorld();
    }
  },
}));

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
  click("#town-button");
  window.dispatchEvent(new Event("resize"));
  frame(200);
  expect(position()).toBe(square);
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
  click("#town-back");
  frame(600);
  expect(viewport.getAttribute("aria-label")).toBe(STRINGS.sceneLabel);
  click("#town-button");
  frame(700);
  expect(position()).toBe(square);
  vi.restoreAllMocks();
});
