import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createRouter } from "../logic/path";
import { createTerrain } from "../logic/terrain";
import { TOWN } from "../logic/townMap";
import {
  MARK_HOUSE,
  MARK_PLOT,
  buildOverheadMarks,
  buildTownScene,
} from "./townScene";

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      found.push(o);
    }
  });
  return found;
}

const colorsOf = (root: THREE.Object3D): number[] =>
  meshes(root).map((m) =>
    (m.material as THREE.MeshBasicMaterial).color.getHex(),
  );

describe("town scene", () => {
  const scene = buildTownScene(TOWN);
  scene.updateMatrixWorld(true);

  it("uses toon shading and a back-face outline for every lit object", () => {
    const materials = meshes(scene).map((m) => m.material as THREE.Material);
    const lit = materials.filter((m) => m.side !== THREE.BackSide);
    expect(lit.length).toBeGreaterThan(20);
    expect(lit.every((m) => m instanceof THREE.MeshToonMaterial)).toBe(true);
    const outlines = materials.filter((m) => m.side === THREE.BackSide);
    expect(outlines.length).toBeGreaterThan(10);
  });

  it("stays low-poly", () => {
    let triangles = 0;
    for (const mesh of meshes(scene)) {
      const count = mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
      triangles += ((mesh.geometry.index?.count ?? 0) / 3) * count;
    }
    expect(triangles).toBeLessThan(60000);
  });

  it("keeps every building above the ground and the scene in bounds", () => {
    // The outline shells are 5% larger. They sink into the ground. Skip them.
    const lit = meshes(scene).filter(
      (m) => (m.material as THREE.Material).side !== THREE.BackSide,
    );
    const box = new THREE.Box3();
    for (const m of lit.filter((o) => !(o instanceof THREE.InstancedMesh))) {
      m.geometry.computeBoundingBox();
      const own = m.geometry.boundingBox as THREE.Box3;
      box.union(own.clone().applyMatrix4(m.matrixWorld));
    }
    expect(box.min.y).toBeGreaterThanOrEqual(-0.1);
    expect(box.max.y).toBeLessThan(40);
  });

  it("puts a roof on the church above its walls", () => {
    const church = TOWN.landmarks[0]!.parts[0]!;
    const above = meshes(scene).filter((m) => {
      const box = new THREE.Box3().setFromObject(m);
      return (
        Math.abs(m.position.x - church.x) < 1 &&
        Math.abs(m.position.z - church.z) < 1 &&
        box.max.y > 6
      );
    });
    expect(above.length).toBeGreaterThan(0);
  });

  it("shows a door on the wall at each building entrance", () => {
    const buildings = [
      ...TOWN.landmarks.map((l) => ({ box: l.parts[0]!, door: l.door })),
      ...TOWN.sites
        .filter((s) => s.type === "house")
        .map((s) => ({ box: s.boundary, door: s.door })),
    ];
    for (const { box, door } of buildings) {
      const ray = new THREE.Raycaster(
        new THREE.Vector3(door.x, 1, door.z),
        new THREE.Vector3(box.x - door.x, 0, box.z - door.z).normalize(),
        0,
        1,
      );
      expect(ray.intersectObject(scene)[0]?.object.name).toBe("door");
    }
  });

  it("draws no home marks in the play scene", () => {
    const colors = colorsOf(scene);
    expect(colors).not.toContain(MARK_HOUSE);
    expect(colors).not.toContain(MARK_PLOT);
  });
});

describe("overhead marks", () => {
  const router = createRouter(createTerrain(TOWN));
  const routes = new Map(
    TOWN.sites.map((s) => [s.id, router.route(TOWN.spawn, s.door) ?? []]),
  );
  const marks = buildOverheadMarks(TOWN, routes);

  it("marks houses and plots in two colors with routes", () => {
    const colors = colorsOf(marks);
    expect(colors).toContain(MARK_HOUSE);
    expect(colors).toContain(MARK_PLOT);
    expect(colors.every((c) => c === MARK_HOUSE || c === MARK_PLOT)).toBe(true);
    const houses = TOWN.sites.filter((s) => s.type === "house").length;
    // Each site has a boundary, a door and at least one route line.
    expect(
      colors.filter((c) => c === MARK_HOUSE).length,
    ).toBeGreaterThanOrEqual(houses * 3);
    expect(meshes(marks).length).toBeGreaterThanOrEqual(TOWN.sites.length * 3);
  });

  it("draws nothing extra for a site without a route", () => {
    const bare = buildOverheadMarks(TOWN, new Map());
    expect(meshes(bare)).toHaveLength(TOWN.sites.length * 2);
  });
});
