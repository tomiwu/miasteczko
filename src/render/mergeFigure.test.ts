import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createCharacter } from "../character";
import { DEFAULT_LOOK, HAIR_STYLES, SHOP_OUTFITS } from "../choices";
import { mergeFigure } from "./mergeFigure";

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) found.push(o);
  });
  return found;
}

// The part of the corners whose normal agrees with the side of the triangle.
// A mirrored part with the wrong corner order gives a low value.
function facing(root: THREE.Object3D): number {
  let good = 0;
  let all = 0;
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  for (const mesh of meshes(root)) {
    const points = mesh.geometry.getAttribute("position");
    const normals = mesh.geometry.getAttribute("normal");
    const index = mesh.geometry.index!;
    for (let i = 0; i < index.count; i += 3) {
      a!.fromBufferAttribute(points, index.getX(i));
      b!.fromBufferAttribute(points, index.getX(i + 1)).sub(a!);
      c!.fromBufferAttribute(points, index.getX(i + 2)).sub(a!);
      n!.fromBufferAttribute(normals, index.getX(i));
      all++;
      if (b!.cross(c!).dot(n!) >= 0) good++;
    }
  }
  return good / all;
}

describe("mergeFigure", () => {
  it("keeps the size of every hair style and outfit with few meshes", () => {
    SHOP_OUTFITS.forEach((outfit, i) => {
      const hairStyle = HAIR_STYLES[i % HAIR_STYLES.length]!.id;
      const look = { ...DEFAULT_LOOK, outfit: outfit.id, hairStyle };
      const before = new THREE.Box3().setFromObject(createCharacter(look));
      const body = createCharacter(look);
      expect(mergeFigure(body)).toHaveLength(2);
      const after = new THREE.Box3().setFromObject(body);
      expect(after.min.distanceTo(before.min)).toBeLessThan(0.02);
      expect(after.max.distanceTo(before.max)).toBeLessThan(0.02);
      expect(meshes(body).length).toBeLessThanOrEqual(7);
    });
  });

  it("keeps the outside of mirrored parts on the outside", () => {
    const body = createCharacter();
    mergeFigure(body);
    expect(facing(body)).toBeGreaterThan(0.97);
  });

  it("keeps the color of each part and the soft edge of the cheeks", () => {
    const root = new THREE.Group();
    const red = new THREE.MeshToonMaterial({ color: 0xff0000 });
    const blue = new THREE.MeshToonMaterial({ color: 0x0000ff });
    root.add(
      new THREE.Mesh(new THREE.PlaneGeometry(), red),
      new THREE.Mesh(new THREE.PlaneGeometry(), blue),
    );
    mergeFigure(root);
    const colors = meshes(root)[0]!.geometry.getAttribute("color");
    expect([colors.getX(0), colors.getZ(0)]).toEqual([1, 0]);
    expect([colors.getX(4), colors.getZ(4)]).toEqual([0, 1]);

    const body = createCharacter();
    mergeFigure(body);
    const soft = meshes(body).filter(
      (m) => (m.material as THREE.Material).transparent,
    );
    expect(soft).toHaveLength(1);
    expect(soft[0]!.geometry.getAttribute("color").getW(1)).toBe(0);
  });
});
