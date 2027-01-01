import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createCharacter } from "./character";

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      found.push(node);
    }
  });
  return found;
}

function named(root: THREE.Object3D, name: string): THREE.Object3D {
  const node = root.getObjectByName(name);
  if (!node) {
    throw new Error(`Missing part: ${name}`);
  }
  return node;
}

describe("createCharacter", () => {
  const character = createCharacter();
  character.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(character);

  it("uses only solid toon-shaded shapes", () => {
    const all = meshes(character);
    expect(all.length).toBeGreaterThan(20);
    for (const mesh of all) {
      expect(mesh.material).toBeInstanceOf(THREE.MeshToonMaterial);
      expect(mesh.geometry).not.toBeInstanceOf(THREE.PlaneGeometry);
      expect((mesh.material as THREE.MeshToonMaterial).map).toBeNull();
    }
  });

  it("keeps the shapes low-poly", () => {
    const triangles = meshes(character).reduce(
      (sum, mesh) => sum + (mesh.geometry.index?.count ?? 0) / 3,
      0,
    );
    expect(triangles).toBeLessThan(3000);
  });

  it("has a large chibi head on a small body", () => {
    const headBox = new THREE.Box3().setFromObject(named(character, "head"));
    const headHeight = headBox.max.y - headBox.min.y;
    expect(headHeight / (box.max.y - box.min.y)).toBeGreaterThan(0.38);
    expect(box.min.y).toBeCloseTo(0, 1);
  });

  it("looks different from the front and the back", () => {
    const eye = new THREE.Box3().setFromObject(named(character, "eye"));
    const tail = new THREE.Box3().setFromObject(named(character, "ponytail"));
    expect(eye.min.z).toBeGreaterThan(0);
    expect(tail.max.z).toBeLessThan(0);
  });

  it("shares one gradient map between all materials", () => {
    const maps = new Set(
      meshes(character).map(
        (m) => (m.material as THREE.MeshToonMaterial).gradientMap,
      ),
    );
    expect(maps.size).toBe(1);
  });
});
