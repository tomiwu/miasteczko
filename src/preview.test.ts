import { DEFAULT_LOOK } from "./choices";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createPreview, fitDistance, TURN_STEP } from "./preview";

function settle(preview: ReturnType<typeof createPreview>): void {
  for (let i = 0; i < 300; i += 1) {
    preview.step(1 / 60);
  }
}

// A value below 1 means that each character vertex is inside the view.
function largestScreenOffset(
  preview: ReturnType<typeof createPreview>,
): number {
  preview.scene.updateMatrixWorld(true);
  preview.camera.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  let largest = 0;
  preview.character.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) {
      return;
    }
    const positions = node.geometry.getAttribute("position");
    for (let i = 0; i < positions.count; i += 1) {
      point.fromBufferAttribute(positions, i);
      point.applyMatrix4(node.matrixWorld).project(preview.camera);
      largest = Math.max(largest, Math.abs(point.x), Math.abs(point.y));
    }
  });
  return largest;
}

describe("createPreview", () => {
  it("shows a new look at once and keeps the turn angle", () => {
    const preview = createPreview(1280, 720);
    preview.turnBy(2);
    settle(preview);
    preview.setLook({
      ...DEFAULT_LOOK,
      skin: "deep",
      eyes: "happy",
      hairStyle: "curls",
    });
    expect(preview.yawDegrees()).toBe(90);
    const eyes = preview.character.getObjectByName("eyes");
    expect(eyes?.userData["style"]).toBe("happy");
    const hair = preview.character.getObjectByName("hair");
    expect(hair?.userData["style"]).toBe("curls");
    expect(preview.scene.getObjectByName("character")).toBe(preview.character);
  });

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

  it.each([
    [1280, 720],
    [600, 900],
    [400, 800],
    [0, 0],
  ])("keeps the character in view at each turn step (%i x %i)", (w, h) => {
    const preview = createPreview(w, h);
    for (let turn = 0; turn < 8; turn += 1) {
      expect(largestScreenOffset(preview)).toBeLessThan(1);
      preview.turnBy(1);
      settle(preview);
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
