import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK } from "../choices";
import { distance } from "../logic/geometry";
import { TOWN, bankSide } from "../logic/townMap";
import { DECK_HEIGHT, MARK_HOUSE } from "./townScene";
import {
  CAMERA_BACK,
  CAMERA_UP,
  controlsFrom,
  createTownView,
  type TownView,
} from "./townView";

function visible(object: THREE.Object3D): boolean {
  return object.visible && (!object.parent || visible(object.parent));
}

function markMeshes(view: TownView): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  view.scene.traverse((o) => {
    const material = (o as THREE.Mesh).material as
      THREE.MeshBasicMaterial | undefined;
    if (
      material?.color?.getHex() === MARK_HOUSE &&
      material.type === "MeshBasicMaterial"
    ) {
      found.push(o as THREE.Mesh);
    }
  });
  return found;
}

const view = createTownView(1280, 720);

describe("town view play camera", () => {
  it("starts on the market square with the character in the scene", () => {
    view.toSquare();
    expect(distance(view.walker, TOWN.spawn)).toBe(0);
    expect(view.character.position.x).toBe(TOWN.spawn.x);
    expect(view.scene.children).toContain(view.character);
    view.setLook(DEFAULT_LOOK);
  });

  it("keeps the camera behind the character for every heading", () => {
    for (let heading = 0; heading < 6.3; heading += 0.9) {
      view.walker.heading = heading;
      view.step(0);
      const forward = new THREE.Vector3(
        Math.sin(heading),
        0,
        Math.cos(heading),
      );
      const back = new THREE.Vector3(
        view.walker.x - view.camera.position.x,
        0,
        view.walker.z - view.camera.position.z,
      );
      expect(back.length()).toBeCloseTo(CAMERA_BACK);
      expect(back.normalize().dot(forward)).toBeCloseTo(1);
      expect(view.camera.position.y).toBe(CAMERA_UP);
      // The character is in front of the camera and faces away from it.
      const look = view.camera.getWorldDirection(new THREE.Vector3());
      expect(look.dot(forward)).toBeGreaterThan(0.5);
    }
  });

  it("moves with the arrow keys and stops when they are released", () => {
    view.toSquare();
    const start = { x: view.walker.x, z: view.walker.z };
    view.press("ArrowUp", true);
    view.step(0.2);
    expect(distance(view.walker, start)).toBeGreaterThan(1);
    expect(view.character.rotation.y).toBe(view.walker.heading);
    view.press("ArrowUp", false);
    const stopped = { x: view.walker.x, z: view.walker.z };
    view.step(0.2);
    expect(distance(view.walker, stopped)).toBe(0);
  });

  it("stands on top of the wooden approach at the castle door", () => {
    view.toSquare();
    Object.assign(
      view.walker,
      TOWN.landmarks.find((l) => l.id === "castle")!.door,
    );
    view.step(0);
    expect(view.character.position.y).toBe(DECK_HEIGHT);
  });

  it("stops when the page loses focus during a key press", () => {
    view.toSquare();
    view.press("ArrowUp", true);
    view.releaseKeys();
    view.step(0.2);
    expect(distance(view.walker, TOWN.spawn)).toBe(0);
  });

  it("walks to a click on the ground and ignores a click on the sky", () => {
    view.toSquare();
    expect(view.click(0, -0.4)).toBe(true);
    expect(view.walker.route.length).toBeGreaterThan(0);
    for (let i = 0; i < 300; i += 1) {
      view.step(1 / 30);
    }
    expect(view.walker.route).toEqual([]);
    expect(view.click(0, 0.9)).toBe(false);
  });

  it("returns to the square for a restored visit", () => {
    view.walker.x += 20;
    view.press("ArrowLeft", true);
    view.toSquare();
    view.step(0.1);
    expect(distance(view.walker, TOWN.spawn)).toBe(0);
  });

  it("changes the aspect on resize", () => {
    view.resize(640, 640);
    expect(view.camera.aspect).toBe(1);
    view.resize(0, 0);
    expect(view.camera.aspect).toBe(1);
    view.resize(1280, 720);
    expect(view.camera.aspect).toBeCloseTo(16 / 9);
  });

  it("maps the arrow keys to controls", () => {
    expect(controlsFrom(new Set())).toEqual({ forward: 0, turn: 0 });
    expect(controlsFrom(new Set(["ArrowUp", "ArrowLeft"]))).toEqual({
      forward: 1,
      turn: 1,
    });
    expect(controlsFrom(new Set(["ArrowDown", "ArrowRight"]))).toEqual({
      forward: -1,
      turn: -1,
    });
    expect(controlsFrom(new Set(["ArrowUp", "ArrowDown"]))).toEqual({
      forward: 0,
      turn: 0,
    });
  });
});

describe("town view overhead test view", () => {
  it("shows the marks only in the overhead view", () => {
    view.setOverhead(false);
    expect(view.isOverhead()).toBe(false);
    const marks = markMeshes(view);
    expect(marks.length).toBeGreaterThan(0);
    expect(marks.some(visible)).toBe(false);
    view.setOverhead(true);
    expect(view.isOverhead()).toBe(true);
    expect(marks.every(visible)).toBe(true);
    view.setOverhead(false);
    expect(marks.some(visible)).toBe(false);
  });

  it("looks straight down with north at the top", () => {
    view.setOverhead(true);
    view.step(0);
    const look = view.camera.getWorldDirection(new THREE.Vector3());
    expect(look.y).toBeCloseTo(-1);
    const north = new THREE.Vector3(TOWN.spawn.x, 0, TOWN.spawn.z - 50);
    const south = new THREE.Vector3(TOWN.spawn.x, 0, TOWN.spawn.z + 50);
    expect(north.project(view.camera).y).toBeGreaterThan(
      south.project(view.camera).y,
    );
    // The whole town fits in the picture.
    for (const corner of [
      [TOWN.bounds.minX, TOWN.bounds.minZ],
      [TOWN.bounds.maxX, TOWN.bounds.maxZ],
    ] as const) {
      const p = new THREE.Vector3(corner[0], 0, corner[1]).project(view.camera);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
    }
  });

  it("routes a click on a castle door across the river", () => {
    view.toSquare();
    view.setOverhead(true);
    const door = TOWN.landmarks.find((l) => l.id === "castle")!.door;
    const ndc = new THREE.Vector3(door.x, 0, door.z).project(view.camera);
    expect(view.click(ndc.x, ndc.y)).toBe(true);
    for (let i = 0; i < 1500; i += 1) {
      view.step(1 / 30);
    }
    expect(distance(view.walker, door)).toBeLessThan(0.5);
    expect(bankSide(TOWN, view.walker)).toBe(-1);
    view.setOverhead(false);
  });
});
