import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createPreview, fitDistance, TURN_STEP } from "./preview";

function settle(preview: ReturnType<typeof createPreview>): void {
  for (let i = 0; i < 300; i += 1) {
    preview.step(1 / 60);
  }
}

describe("createPreview", () => {
  it("contains the character and lights", () => {
    const preview = createPreview(1280, 720);
    expect(preview.scene.getObjectByName("character")).toBe(preview.character);
    const lights = preview.scene.children.filter(
      (c) => c instanceof THREE.Light,
    );
    expect(lights.length).toBeGreaterThanOrEqual(2);
  });

  it("turns to the requested step and stops", () => {
    const preview = createPreview(1280, 720);
    expect(preview.yawDegrees()).toBe(0);
    preview.turnBy(1);
    preview.step(1 / 60);
    expect(preview.yawDegrees()).toBeGreaterThanOrEqual(0);
    settle(preview);
    expect(preview.yawDegrees()).toBe(45);
    preview.turnBy(3);
    settle(preview);
    expect(preview.yawDegrees()).toBe(180);
    expect(TURN_STEP).toBeCloseTo(Math.PI / 4);
  });

  it("wraps a turn to the left into 0..359 degrees", () => {
    const preview = createPreview(1280, 720);
    preview.turnBy(-1);
    settle(preview);
    expect(preview.yawDegrees()).toBe(315);
  });

  it("moves only part of the way in one short step", () => {
    const preview = createPreview(1280, 720);
    preview.turnBy(4);
    preview.step(0.01);
    const yaw = preview.yawDegrees();
    expect(yaw).toBeGreaterThan(0);
    expect(yaw).toBeLessThan(180);
  });

  it("keeps the character in view for wide and narrow windows", () => {
    for (const [w, h] of [
      [1280, 720],
      [600, 900],
      [0, 0],
    ] as const) {
      const preview = createPreview(w, h);
      preview.camera.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(preview.character);
      const corners = [box.min, box.max].map((p) =>
        p.clone().project(preview.camera),
      );
      for (const c of corners) {
        expect(Math.abs(c.x)).toBeLessThan(1);
        expect(Math.abs(c.y)).toBeLessThan(1);
      }
    }
  });

  it("moves the camera back when the window gets narrow", () => {
    expect(fitDistance(0.5)).toBeGreaterThan(fitDistance(1.78));
    const preview = createPreview(1280, 720);
    const wide = preview.camera.position.z;
    preview.resize(400, 800);
    expect(preview.camera.position.z).toBeGreaterThan(wide);
  });
});
