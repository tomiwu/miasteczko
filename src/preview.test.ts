import { DEFAULT_LOOK, HAIR_STYLES } from "./choices";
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

  it("turns to the front by the shortest way", () => {
    const preview = createPreview(1280, 720);
    preview.turnBy(7);
    settle(preview);
    expect(preview.yawDegrees()).toBe(315);
    preview.faceFront();
    settle(preview);
    expect(preview.yawDegrees()).toBe(0);
    preview.turnBy(2);
    settle(preview);
    preview.faceFront();
    settle(preview);
    expect(preview.yawDegrees()).toBe(0);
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

  it.each(HAIR_STYLES)(
    "keeps $id in a narrow view between turn steps",
    ({ id }) => {
      const preview = createPreview(400, 800);
      preview.setLook({ ...DEFAULT_LOOK, hairStyle: id });
      for (let i = 0; i < 32; i++) {
        preview.character.rotation.y = (i * TURN_STEP) / 4;
        expect(largestScreenOffset(preview)).toBeLessThan(1);
      }
    },
  );
});

interface FrontView {
  // The share of chin and cheek samples that hair hides.
  chinHidden: number;
  cheeksHidden: number;
  // The number of samples that show each part.
  tail: number;
  lowHair: number;
  lowTies: number;
}

function isInside(node: THREE.Object3D, name: string): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) {
    if (n.name === name) {
      return true;
    }
  }
  return false;
}

function share(list: boolean[]): number {
  return list.filter(Boolean).length / list.length;
}

// Sends rays from the real camera. It finds what the player sees from the front.
function frontView(style: string): FrontView {
  const preview = createPreview(1280, 720);
  preview.setLook({ ...DEFAULT_LOOK, hairStyle: style });
  preview.scene.updateMatrixWorld(true);
  const origin = preview.camera.position;
  const ray = new THREE.Raycaster();
  const chin: boolean[] = [];
  const cheeks: boolean[] = [];
  const seen = { tail: 0, lowHair: 0, lowTies: 0 };
  for (let ix = -24; ix <= 24; ix += 1) {
    for (let iy = 14; iy <= 62; iy += 1) {
      const y = iy * 0.04;
      const target = new THREE.Vector3(ix * 0.04, y, 0.4);
      ray.set(origin, target.sub(origin).normalize());
      const hits = ray.intersectObject(preview.character, true);
      const first = hits[0]?.object;
      if (!first) {
        continue;
      }
      const hair = isInside(first, "hair");
      const body = hits.find((h) => !isInside(h.object, "hair"))?.object;
      if (body?.name === "head" && y < 1.4) {
        chin.push(hair);
      }
      if (body?.name === "blush") {
        cheeks.push(hair);
      }
      if (isInside(first, "ponytail")) {
        seen.tail += 1;
      }
      if (hair && y < 1.1) {
        seen[first.userData["hair"] ? "lowHair" : "lowTies"] += 1;
      }
    }
  }
  return { ...seen, chinHidden: share(chin), cheeksHidden: share(cheeks) };
}

describe("hair from the front", () => {
  it.each(HAIR_STYLES.map((style) => style.id))(
    "keeps the chin and the cheeks free with the style %s",
    (style) => {
      const view = frontView(style);
      expect(view.chinHidden).toBeLessThan(0.15);
      expect(view.cheeksHidden).toBe(0);
    },
  );

  it("shows the ponytail", () => {
    expect(frontView("ponytail").tail).toBeGreaterThan(25);
  });

  it("shows the braids and their ties in front of the arms", () => {
    const view = frontView("braids");
    expect(view.lowHair).toBeGreaterThan(20);
    expect(view.lowTies).toBeGreaterThan(2);
  });
});
