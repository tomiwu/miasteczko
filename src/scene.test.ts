import { describe, expect, it } from "vitest";
import { createTestScene } from "./scene";
import { STRINGS } from "./strings";

describe("createTestScene", () => {
  it("builds a lit 3D scene and rotates the block on step", () => {
    const handle = createTestScene(1280, 720);
    expect(STRINGS.appTitle).toBe("Miasteczko");
    expect(handle.scene.children.length).toBeGreaterThanOrEqual(4);
    const startRotation = handle.block.rotation.y;
    handle.step(1);
    expect(handle.block.rotation.y).toBeGreaterThan(startRotation);
  });

  it("clamps zero dimensions on creation and resize", () => {
    const handle = createTestScene(0, 0);
    expect(handle.camera.aspect).toBe(1);
    handle.resize(800, 400);
    expect(handle.camera.aspect).toBe(2);
    handle.resize(0, 0);
    expect(handle.camera.aspect).toBe(1);
  });
});
