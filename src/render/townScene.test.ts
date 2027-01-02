import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { boxContains, distance } from "../logic/geometry";
import { createRelief } from "../logic/heights";
import { banksAt } from "../logic/river";
import { groundMesh } from "./ground";
import { createRouter } from "../logic/path";
import { createTerrain } from "../logic/terrain";
import {
  CHARACTER_RADIUS,
  solidBoxes,
  TOWN,
  withAllSitesBuilt,
} from "../logic/townMap";
import {
  MARK_HOUSE,
  MARK_PLOT,
  buildOverheadMarks,
  buildTownScene,
  showStrongBorders,
  signName,
} from "./townScene";
import { parcelSign } from "./models";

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

const relief = createRelief(TOWN);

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
      const vertices = mesh.geometry.getAttribute("position").count;
      triangles += ((mesh.geometry.index?.count ?? vertices) / 3) * count;
    }
    expect(triangles).toBeLessThan(60000);
  });

  it.each(TOWN.crossings)(
    "keeps the $id deck above level water",
    ({ deck }) => {
      const ray = new THREE.Raycaster(
        new THREE.Vector3(deck.x, 4, deck.z),
        new THREE.Vector3(0, -1, 0),
      );
      const top = ray.intersectObject(scene)[0]!.point.y;
      expect(top).toBeGreaterThanOrEqual(0.8);
      expect(top).toBeLessThanOrEqual(1.2);
    },
  );

  it("uses instances only for trees that can go out of view", () => {
    const instances = meshes(scene).filter(
      (m) => m instanceof THREE.InstancedMesh,
    );
    expect(instances).toHaveLength(2);
    for (const m of instances) expect(m.parent?.name).toBe("trees");
  });

  it("keeps the scene within the elevation range and roof limit", () => {
    // The larger outline shells go below the ground. Skip them.
    const lit = meshes(scene).filter(
      (m) => (m.material as THREE.Material).side !== THREE.BackSide,
    );
    const box = new THREE.Box3();
    for (const m of lit.filter((o) => !(o instanceof THREE.InstancedMesh))) {
      m.geometry.computeBoundingBox();
      const own = m.geometry.boundingBox as THREE.Box3;
      box.union(own.clone().applyMatrix4(m.matrixWorld));
    }
    // The lowest point is at -0.598. The foundations extend below the surface.
    expect(box.min.y).toBeGreaterThanOrEqual(-0.7);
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
      // Measure from the feet of the player. The low ray finds a door that floats.
      for (const height of [0.1, 1, 2.1]) {
        ray.ray.origin.y = relief.walk(door) + height;
        expect(ray.intersectObject(scene)[0]?.object.name).toBe("door");
      }
    }
  });

  it("extends each outline down to the ground with its wall", () => {
    const v = new THREE.Vector3();
    const shells = scene.children
      .filter((child) => child.userData["solids"])
      .flatMap(meshes)
      .filter((m) => m.parent instanceof THREE.Mesh && m.parent.name)
      // The door has a scaled copy of its own shape as an outline.
      .filter((m) => m.parent!.name !== "door")
      .filter((m) => (m.material as THREE.Material).side === THREE.BackSide);
    expect(shells.length).toBeGreaterThan(20);
    for (const m of shells) {
      const p = m.geometry.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > 0.001) continue;
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        expect(v.y, m.parent!.name).toBeLessThan(relief.ground(v));
      }
    }
  });

  it("shows a model at each solid and leaves the plots empty", () => {
    const ray = new THREE.Raycaster();
    ray.ray.direction.set(0, -1, 0);
    const height = (x: number, z: number) => {
      ray.ray.origin.set(x, 40, z);
      return ray.intersectObject(scene)[0]!.point.y - relief.ground({ x, z });
    };
    for (const box of solidBoxes(TOWN)) {
      expect(height(box.x, box.z)).toBeGreaterThan(0.2);
    }
    for (const { boundary: b, type, id } of TOWN.sites) {
      for (let u = -b.hu; u <= b.hu; u += 0.5) {
        for (let v = -b.hv; v <= b.hv; v += 0.5) {
          const x = b.x + u * Math.cos(b.a) - v * Math.sin(b.a);
          const z = b.z + u * Math.sin(b.a) + v * Math.cos(b.a);
          if (type === "plot") expect(height(x, z), id).toBeLessThan(0.1);
          else expect(height(x, z), id).toBeGreaterThan(3);
        }
      }
    }
  });

  it("keeps the low part of each model inside its solid area", () => {
    // The player stops one radius from a solid. A model must not go past that.
    const solids = [
      ...solidBoxes(TOWN),
      TOWN.castleApproach,
      ...TOWN.crossings.map((c) => c.deck),
    ];
    const v = new THREE.Vector3();
    const models = meshes(scene).filter(
      (m) =>
        m.name &&
        m.name !== "door" &&
        m.name !== "parcel-borders" &&
        !m.name.startsWith("sign-") &&
        !(m instanceof THREE.InstancedMesh),
    );
    expect(models.length).toBeGreaterThan(20);
    for (const m of models) {
      const p = m.geometry.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        const inside = solids.some((s) => boxContains(s, v, CHARACTER_RADIUS));
        expect(v.y > relief.ground(v) + 2 || inside, m.name).toBe(true);
      }
    }
  });

  it("keeps the models out of each route to a house or plot", () => {
    const router = createRouter(createTerrain(withAllSitesBuilt(TOWN)));
    for (const site of TOWN.sites) {
      let start = new THREE.Vector3(TOWN.spawn.x, 1, TOWN.spawn.z);
      const route = router.route(TOWN.spawn, site.door);
      expect(route?.at(-1), site.id).toEqual(site.door);
      for (const p of route!) {
        const end = new THREE.Vector3(p.x, 1, p.z);
        const direction = end.clone().sub(start).normalize();
        const ray = new THREE.Raycaster(
          start,
          direction,
          0,
          start.distanceTo(end),
        );
        expect(ray.intersectObject(scene).length, site.id).toBe(0);
        start = end;
      }
    }
  });

  it("puts one turret on the castle and the slides at the south pool", () => {
    const castle = TOWN.landmarks.find((l) => l.id === "castle")!;
    const turrets = meshes(scene).filter((m) => m.name === "turret");
    expect(turrets).toHaveLength(1);
    const { x, z } = castle.parts[1]!;
    expect(turrets[0]!.position).toMatchObject({ x, z });
    const south = Math.max(...TOWN.pools.map((p) => p.z));
    expect(scene.getObjectByName("slide")!.position.z).toBe(south);
    expect(meshes(scene).filter((m) => m.name === "market")).toHaveLength(
      TOWN.market.length,
    );
  });

  it("draws no home marks in the play scene", () => {
    const colors = colorsOf(scene);
    expect(colors).not.toContain(MARK_HOUSE);
    expect(colors).not.toContain(MARK_PLOT);
  });

  it("draws the overhead marks after all town groups", () => {
    const marks = buildOverheadMarks(TOWN, new Map());
    scene.traverse((node) => {
      if (node instanceof THREE.Group)
        expect(node.renderOrder).toBeLessThan(marks.renderOrder);
    });
  });

  it("puts a fountain, lamps and benches on the square", () => {
    for (const name of ["fountain", "lamp", "bench"]) {
      const item = scene.getObjectByName(name);
      expect(item, name).toBeDefined();
      expect(boxContains(TOWN.square, item!.position)).toBe(true);
      expect(solidBoxes(TOWN).some((b) => boxContains(b, item!.position))).toBe(
        true,
      );
    }
  });
});

describe("overhead marks", () => {
  const router = createRouter(createTerrain(TOWN));
  const routes = new Map(
    TOWN.sites.map((s) => [s.id, router.route(TOWN.spawn, s.door) ?? []]),
  );
  const marks = buildOverheadMarks(TOWN, routes);

  it("keeps each mark on the ground plane for the perspective camera", () => {
    for (const mesh of meshes(marks)) expect(mesh.position.y).toBe(0);
  });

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

describe("parcel borders and signs", () => {
  const scene = buildTownScene(TOWN);
  const signs = TOWN.parcels.map((p) => ({
    parcel: p,
    sign: scene.getObjectByName(signName(p.id)) as THREE.Mesh,
  }));
  const borders = scene.getObjectByName("parcel-borders")!;

  it("puts one sign with a house icon and a price on each free parcel", () => {
    for (const { parcel, sign } of signs) {
      expect(sign, parcel.id).toBeDefined();
      expect(sign.geometry.getAttribute("position").count).toBeGreaterThan(60);
    }
    const owned = { ...TOWN.parcels[0]!, owner: "me" };
    const rest = buildTownScene({ ...TOWN, parcels: [owned] });
    expect(rest.getObjectByName(signName(owned.id))).toBeUndefined();
  });

  it("draws a longer price with more digits", () => {
    const count = (price: number) =>
      parcelSign(TOWN.parcels[0]!.box, price, "x").geometry.getAttribute(
        "position",
      ).count;
    expect(count(100)).toBeGreaterThan(count(10));
    expect(count(10)).toBeGreaterThan(count(1));
  });

  it("stands each sign outside its parcel, away from the access point", () => {
    for (const { parcel, sign } of signs) {
      expect(boxContains(parcel.box, sign.position), parcel.id).toBe(false);
      expect(distance(sign.position, parcel.access), parcel.id).toBeGreaterThan(
        0.6,
      );
      expect(distance(sign.position, parcel.box), parcel.id).toBeLessThan(5);
    }
  });

  it("shows strong borders only in the overhead view", () => {
    expect(borders.visible).toBe(false);
    showStrongBorders(scene, true);
    expect(borders.visible).toBe(true);
    showStrongBorders(scene, false);
    expect(borders.visible).toBe(false);
  });

  it("puts the posts and border corners on the ground, outside every parcel", () => {
    for (const { sign } of signs) {
      expect(sign.position.y).toBeCloseTo(relief.ground(sign.position));
    }
    const p = (borders as THREE.Mesh).geometry.getAttribute("position");
    const boxes = TOWN.parcels.map((parcel) => parcel.box);
    for (let i = 0; i < p.count; i++) {
      const at = { x: p.getX(i), z: p.getZ(i) };
      expect(p.getY(i)).toBeCloseTo(relief.ground(at));
      expect(boxes.some((b) => boxContains(b, at, -0.01))).toBe(false);
    }
  });
});

describe("terrain surface", () => {
  it("matches the terrain triangles and puts water over the bed", () => {
    const scene = buildTownScene(TOWN, relief);
    const ground = scene.getObjectByName("ground")!;
    scene.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    ray.ray.direction.set(0, -1, 0);
    for (let z = -45; z < 182; z += 3.7) {
      const { west, east } = banksAt(TOWN.river, z);
      ray.ray.origin.set((west + east) / 2, 4, z);
      const hits = ray.intersectObject(ground);
      expect(hits.some((hit) => Math.abs(hit.point.y) < 1e-5)).toBe(true);
      expect(hits.at(-1)!.point.y).toBeLessThan(0);
      for (const x of [west - 1, east + 1, -82, 90]) {
        ray.ray.origin.x = x;
        const y = ray.intersectObject(ground.children[0]!)[0]!.point.y;
        expect(y).toBeCloseTo(relief.ground({ x, z }), 4);
      }
    }
  });

  it("paints the roads and soft parcel borders on the same smooth mesh", () => {
    const ctx = {
      setTransform: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      createRadialGradient: () => ({ addColorStop: vi.fn() }),
    };
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          return ctx;
        }
      },
    );
    try {
      const mesh = groundMesh(TOWN, relief, [TOWN.trees[0]!]);
      expect(mesh.material.map).toBeInstanceOf(THREE.CanvasTexture);
      expect(ctx.strokeRect).toHaveBeenCalledTimes(TOWN.parcels.length);
      for (const { box } of TOWN.streets) {
        expect(ctx.fillRect).toHaveBeenCalledWith(
          -box.hu,
          -box.hv,
          2 * box.hu,
          2 * box.hv,
        );
      }
      expect(mesh.geometry.index).not.toBeNull();
      const normal = mesh.geometry.getAttribute("normal");
      expect(normal.count).toBe(relief.positions.length / 3);
      expect(normal.array.some((v) => v > 0.1 && v < 0.9)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
