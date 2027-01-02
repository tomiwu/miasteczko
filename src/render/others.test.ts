import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK } from "../choices";
import type { OtherCharacter } from "../logic/otherCharacter";
import { createOthers } from "./others";

function entity(patch: Partial<OtherCharacter> = {}): OtherCharacter {
  return {
    id: "a",
    x: 3,
    z: -4,
    heading: 1,
    look: DEFAULT_LOOK,
    animation: "idle",
    emote: null,
    ...patch,
  };
}

function arms(group: THREE.Object3D): THREE.Object3D[] {
  const found: THREE.Object3D[] = [];
  group.traverse((o) => {
    if (o.userData["side"] !== undefined) found.push(o);
  });
  return found;
}

function shown(group: THREE.Object3D): number {
  return group.children.filter((c) => c.visible).length;
}

const camera = new THREE.PerspectiveCamera();
camera.quaternion.setFromEuler(new THREE.Euler(0.3, 0.7, 0));

describe("createOthers", () => {
  it("builds one figure for each entity and reuses it", () => {
    const others = createOthers(() => 0);
    const list = [entity(), entity({ id: "b" })];
    others.update(list, 0, camera);
    others.update(list, 1, camera);
    expect(others.group.children).toHaveLength(2);
  });

  it("puts a figure at the entity place with its heading", () => {
    const others = createOthers((p) => (p.x > 0 ? 0.5 : 0));
    others.update([entity()], 0, camera);
    const root = others.group.children[0]!;
    expect(root.position.toArray()).toEqual([3, 0.5, -4]);
    expect(root.children[0]!.rotation.y).toBe(1);
  });

  it("uses the same character model as the player", () => {
    const others = createOthers(() => 0);
    others.update([entity()], 0, camera);
    const body = others.group.children[0]!.children[0]!;
    expect(body.name).toBe("character");
    expect(arms(body)).toHaveLength(2);
  });

  it("shows one emoji bubble that faces the camera, or none", () => {
    const others = createOthers(() => 0);
    others.update([entity()], 0, camera);
    const root = others.group.children[0]!;
    // Body and shadow are always shown. Bubbles are the rest.
    expect(shown(root)).toBe(2);
    others.update([entity({ emote: "heart" })], 0, camera);
    expect(shown(root)).toBe(3);
    const bubble = root.children.find((c) => c.visible && c.position.y > 2)!;
    expect(bubble.quaternion.equals(camera.quaternion)).toBe(true);
    others.update([entity({ emote: "star" })], 0, camera);
    expect(shown(root)).toBe(3);
    others.update([entity()], 0, camera);
    expect(shown(root)).toBe(2);
  });

  it("hides a figure that the fog hides", () => {
    const others = createOthers(() => 0);
    const far = new THREE.PerspectiveCamera();
    far.position.set(200, 0, 0);
    others.update([entity()], 0, far);
    expect(others.group.children[0]!.visible).toBe(false);
    others.update([entity()], 0, camera);
    expect(others.group.children[0]!.visible).toBe(true);
  });

  it("keeps the draw cost of a figure small", () => {
    const others = createOthers(() => 0);
    others.update([entity()], 0, camera);
    let meshes = 0;
    others.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    // The player has 55 meshes. Ten townspeople must not slow the town down.
    expect(meshes).toBeLessThanOrEqual(65);
  });

  it("swings the arms and hops while it walks", () => {
    const others = createOthers(() => 0);
    const walking = entity({ animation: "walk" });
    others.update([walking], 0.1, camera);
    const body = others.group.children[0]!.children[0]!;
    const swing = arms(body).map((a) => a.rotation.x);
    expect(swing[0]).not.toBe(0);
    expect(swing[0]).toBeCloseTo(-swing[1]!);
    expect(body.position.y).toBeGreaterThan(0);
    others.update([entity()], 0.1, camera);
    expect(arms(body).every((a) => a.rotation.x === 0)).toBe(true);
    expect(body.position.y).toBe(0);
  });

  it("lifts one arm to wave", () => {
    const others = createOthers(() => 0);
    others.update([entity({ animation: "wave", emote: "star" })], 0, camera);
    const body = others.group.children[0]!.children[0]!;
    const high = arms(body).filter((a) => Math.abs(a.rotation.z) > 1.5);
    expect(high).toHaveLength(1);
  });
});
