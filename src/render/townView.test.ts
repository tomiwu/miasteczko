import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK } from "../choices";
import {
  boxContains,
  distance,
  halfExtent,
  sidePoint,
  type Box,
  type Point,
} from "../logic/geometry";
import { clearLine, deckEnds } from "../logic/path";
import { TRIGGER_RADIUS, buildShops, type Shop } from "../logic/shops";
import { createTerrain } from "../logic/terrain";
import { TOWN, bankSide } from "../logic/townMap";
import { TARGET_HEIGHT, TARGET_MARGIN, createShopPicker } from "./shopTargets";
import {
  createRelief,
  DECK_HEIGHT,
  PLANK_HEIGHT,
  sampleHeight,
} from "../logic/heights";
import { MARK_HOUSE } from "./townScene";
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

// Put the player at a point with its back to another point. Look for its head.
function showsPlayer(v: TownView, at: Point, behind: Point): boolean {
  const heading = Math.atan2(at.x - behind.x, at.z - behind.z);
  Object.assign(v.walker, { x: at.x, z: at.z, heading });
  v.step(0);
  v.leaveRoom();
  v.scene.updateMatrixWorld();
  v.camera.updateMatrixWorld();
  const head = new THREE.Vector3(
    at.x,
    v.character.position.y + 1.7,
    at.z,
  ).project(v.camera);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(head.x, head.y), v.camera);
  const hit = ray
    .intersectObject(v.scene)
    .find(
      (h) => visible(h.object) && h.point.clone().project(v.camera).z >= -1,
    );
  return v.character.getObjectById(hit?.object.id ?? -1) !== undefined;
}

const view = createTownView(1280, 720);
const relief = createRelief(TOWN);

describe("town view play camera", () => {
  it.each([
    ...TOWN.landmarks.map((l) => ({ ...l, box: l.parts[0]! })),
    ...TOWN.sites
      .filter((s) => s.type === "house")
      .map((s) => ({ ...s, box: s.boundary })),
  ])("shows the player in front of the door of $id", ({ box, door }) => {
    const v = createTownView(1280, 720);
    expect(showsPlayer(v, door, box)).toBe(true);
    // The overhead view always shows each building.
    v.setOverhead(true);
    expect(v.scene.getObjectByName("castle")!.parent!.visible).toBe(true);
    expect(v.scene.getObjectByName("church")!.parent!.visible).toBe(true);
  });

  it("shows the player beside a tree", () => {
    const v = createTownView(1280, 720);
    const crowns = v.scene.getObjectByName("trees")!
      .children[0] as THREE.InstancedMesh;
    expect(crowns.count).toBeGreaterThan(0);
    expect(crowns.count).toBeLessThan(TOWN.trees.length / 2);
    const hidden = TOWN.trees.filter(
      (t) => !showsPlayer(v, { x: t.x, z: t.z + 1 }, t),
    );
    expect(hidden).toEqual([]);
    // The overhead view shows all the trees.
    v.setOverhead(true);
    expect(crowns.count).toBe(crowns.instanceMatrix.count);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < crowns.count; i++) {
      crowns.getMatrixAt(i, matrix);
      expect(matrix.elements[13]).toBeGreaterThan(3);
    }
  });

  it("does not cut a building open in front of the camera on any street", () => {
    const v = createTownView(1280, 720);
    const solids: { object: THREE.Object3D; boxes: Box[]; top: number }[] = [];
    v.scene.updateMatrixWorld(true);
    v.scene.traverse((object) => {
      const boxes = object.userData["solids"] as Box[] | undefined;
      if (!boxes) return;
      const top = new THREE.Box3().setFromObject(object).max.y;
      solids.push({ object, boxes, top });
    });
    expect(solids.length).toBeGreaterThan(TOWN.market.length);
    const corners = [-1, 1].flatMap((x) => [-1, 1].map((y) => [x, y] as const));
    const cut = new Set<string>();
    for (const { id, box } of TOWN.streets) {
      for (let u = -box.hu; u <= box.hu; u += 2) {
        for (let turn = 0; turn < 8; turn += 1) {
          v.walker.x = box.x + u * Math.cos(box.a);
          v.walker.z = box.z + u * Math.sin(box.a);
          v.walker.heading = Math.PI / 2 - box.a + (turn * Math.PI) / 4;
          v.step(0);
          v.leaveRoom();
          // The near plane must stay out of each visible solid.
          const inside = corners.some(([x, y]) => {
            const p = new THREE.Vector3(x, y, -1).unproject(v.camera);
            return solids.some(
              ({ object, boxes, top }) =>
                visible(object) &&
                p.y < top &&
                boxes.some((b) => boxContains(b, p)),
            );
          });
          if (inside) cut.add(id);
        }
      }
    }
    expect([...cut]).toEqual([]);
  });

  it("hides a lamp or a flower bed close to the camera only", () => {
    const v = createTownView(1280, 720);
    const decor: THREE.Object3D[] = [];
    v.scene.traverse((o) => {
      if (["lamp", "garden", "bench", "fountain"].includes(o.name)) {
        decor.push(o);
      }
    });
    for (let turn = 0; turn < 8; turn += 1) {
      v.walker.heading = TOWN.spawnHeading + (turn * Math.PI) / 4;
      v.step(0);
      const shown = decor.filter(visible);
      const gaps = shown.map((o) => distance(o.position, v.camera.position));
      expect(Math.min(...gaps)).toBeGreaterThan(5);
      expect(shown.length).toBeGreaterThan(decor.length / 2);
    }
    v.setOverhead(true);
    expect(decor.every(visible)).toBe(true);
  });

  it("keeps the player and the tower cap in view beside the market trees", () => {
    const v = createTownView(1280, 720);
    v.camera.updateMatrixWorld();
    const tower = v.scene.getObjectByName("clock")!;
    const top = new THREE.Box3().setFromObject(tower).max.y;
    expect(tower.position.clone().setY(top).project(v.camera).y).toBeLessThan(
      1,
    );
    for (const bed of TOWN.gardens) {
      expect(showsPlayer(v, sidePoint(bed, "S", 0.6), bed)).toBe(true);
    }
  });

  it("puts the player on free ground in front of each landmark", () => {
    const v = createTownView(1280, 720);
    const terrain = createTerrain(TOWN);
    for (const { id, door, parts } of TOWN.landmarks) {
      v.visit(id);
      expect(distance(v.walker, door), id).toBeCloseTo(9);
      expect(terrain.canStand(v.walker), id).toBe(true);
      expect(clearLine(terrain, v.walker, door), id).toBe(true);
      const ahead = {
        x: v.walker.x + Math.sin(v.walker.heading),
        z: v.walker.z + Math.cos(v.walker.heading),
      };
      expect(distance(ahead, parts[0]!)).toBeLessThan(
        distance(v.walker, parts[0]!),
      );
    }
    v.toSquare();
    v.visit("unknown");
    v.visit(null);
    expect(distance(v.walker, TOWN.spawn)).toBe(0);
  });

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
      expect(view.camera.position.y).toBeCloseTo(
        CAMERA_UP + relief.walk(view.walker),
      );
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
    expect(view.character.position.y).toBeCloseTo(
      sampleHeight(TOWN.castleApproach) + PLANK_HEIGHT,
    );
  });

  it.each(TOWN.crossings)(
    "walks up the $id ramp and onto the deck",
    ({ id, deck }) => {
      view.toSquare();
      view.visit(id);
      expect(view.character.position.y).toBeLessThan(DECK_HEIGHT);
      view.press("ArrowUp", true);
      for (let i = 0; i < 40; i++) view.step(1 / 30);
      view.press("ArrowUp", false);
      view.step(0.5);
      expect(boxContains(deck, view.walker)).toBe(true);
      expect(view.character.position.y).toBeCloseTo(DECK_HEIGHT);
      view.toSquare();
    },
  );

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

describe("town view walk cycle", () => {
  const bodyHeights = (v: TownView, steps: number): number[] =>
    Array.from({ length: steps }, () => {
      v.step(1 / 60);
      return v.character.position.y - relief.walk(v.walker);
    });

  it("swings and bounces during a walk and stands still after it", () => {
    const v = createTownView(1280, 720);
    v.press("ArrowUp", true);
    expect(Math.max(...bodyHeights(v, 30))).toBeGreaterThan(0.03);
    expect(v.gait().swing).toBeGreaterThan(0.5);
    v.press("ArrowUp", false);
    bodyHeights(v, 30);
    expect(v.gait().swing).toBe(0);
    expect(Math.max(...bodyHeights(v, 30))).toBe(0);
  });

  it("stands still against a wall while the key is down", () => {
    const v = createTownView(1280, 720);
    v.press("ArrowUp", true);
    bodyHeights(v, 1200);
    expect(v.gait().swing).toBe(0);
  });

  it("stands still on the square and after a visit to a shop", () => {
    const v = createTownView(1280, 720);
    const walkAhead = (): void => {
      v.press("ArrowUp", true);
      bodyHeights(v, 10);
      expect(v.gait().swing).toBeGreaterThan(0);
    };
    walkAhead();
    v.toSquare();
    expect(v.gait().swing).toBe(0);
    walkAhead();
    Object.assign(v.walker, buildShops(TOWN)[0]!.exit);
    v.step(1 / 60);
    expect(v.roomOpen()).toBe(true);
    v.leaveRoom();
    expect(v.gait().swing).toBe(0);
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
    const ndc = new THREE.Vector3(door.x, relief.walk(door), door.z).project(
      view.camera,
    );
    expect(view.click(ndc.x, ndc.y)).toBe(true);
    for (let i = 0; i < 1500; i += 1) {
      view.step(1 / 30);
    }
    expect(distance(view.walker, door)).toBeLessThan(0.5);
    expect(bankSide(TOWN, view.walker)).toBe(-1);
    view.setOverhead(false);
  });
});

describe("town view shop doors", () => {
  const shops = buildShops(TOWN);
  const run = (v: TownView, seconds: number): void => {
    for (let i = 0; i < seconds * 30; i += 1) {
      v.step(1 / 30);
    }
  };
  const ndcOf = (v: TownView, p: { x: number; z: number }) => {
    v.camera.updateMatrixWorld();
    return new THREE.Vector3(p.x, relief.walk(p), p.z).project(v.camera);
  };

  for (const shop of shops) {
    it(`opens the ${shop.id} once, stops the town and returns outside the same door`, () => {
      const opened: string[] = [];
      const v = createTownView(1280, 720, TOWN, (id) => opened.push(id));
      v.setLook({ ...DEFAULT_LOOK, hairColor: "blue" });
      const before = v.character.children.length;
      v.setOverhead(true);
      const ndc = ndcOf(v, shop.exit);
      // A click only sets a route. It does not open the room.
      expect(v.click(ndc.x, ndc.y)).toBe(true);
      expect(opened).toEqual([]);
      expect(v.roomOpen()).toBe(false);
      run(v, 60);
      expect(opened).toEqual([shop.id]);
      expect(v.roomOpen()).toBe(true);

      // Input has no effect while the room is open.
      const at = { x: v.walker.x, z: v.walker.z };
      v.press("ArrowUp", true);
      expect(v.click(0, 0)).toBe(false);
      v.step(1);
      expect(v.walker.route).toEqual([]);
      expect({ x: v.walker.x, z: v.walker.z }).toEqual(at);
      expect(opened).toHaveLength(1);

      // The exit puts the character on the door anchor, facing away.
      v.leaveRoom();
      expect(v.roomOpen()).toBe(false);
      expect(distance(v.walker, shop.exit)).toBe(0);
      expect(v.walker.heading).toBe(shop.exitHeading);
      expect(v.walker.route).toEqual([]);
      expect(v.character.children).toHaveLength(before);
      // The held key from the room does not carry over. No second entry.
      run(v, 1);
      expect(distance(v.walker, shop.exit)).toBe(0);
      expect(opened).toHaveLength(1);

      // Walk away, then come back for a second visit.
      v.setOverhead(false);
      v.press("ArrowUp", true);
      run(v, 1);
      v.press("ArrowUp", false);
      expect(distance(v.walker, shop.exit)).toBeGreaterThan(TRIGGER_RADIUS);
      v.setOverhead(true);
      const back = ndcOf(v, shop.exit);
      expect(v.click(back.x, back.y)).toBe(true);
      run(v, 20);
      expect(opened).toEqual([shop.id, shop.id]);
      v.leaveRoom();
      expect(distance(v.walker, shop.exit)).toBe(0);
    });
  }

  it("keeps the look and ignores a leave call when no room is open", () => {
    const v = createTownView(1280, 720);
    v.leaveRoom();
    expect(distance(v.walker, TOWN.spawn)).toBe(0);
    expect(v.roomOpen()).toBe(false);
  });

  it("clears an open room when a new visit starts", () => {
    const v = createTownView(1280, 720);
    Object.assign(v.walker, shops[0]!.exit);
    v.step(0);
    expect(v.roomOpen()).toBe(true);
    v.toSquare();
    expect(v.roomOpen()).toBe(false);
  });

  it("marks the two doors with different signs above the door", () => {
    const v = createTownView(1280, 720);
    const signs = shops.map((shop) =>
      v.scene.getObjectByName(`sign-${shop.id}`),
    );
    for (const [i, sign] of signs.entries()) {
      const shop = shops[i]!;
      expect(sign).toBeDefined();
      expect(sign!.position.x).toBe(shop.exit.x);
      expect(sign!.position.z).toBe(shop.exit.z);
      expect(sign!.position.y).toBeGreaterThan(3);
    }
    expect(signs[0]!.children).toHaveLength(5);
    expect(signs[1]!.children).toHaveLength(4);
  });
});

describe("town view walk to a shop", () => {
  const shops = buildShops(TOWN);
  const setUp = () => {
    const opened: string[] = [];
    const v = createTownView(1280, 720, TOWN, (id) => opened.push(id));
    const run = (seconds: number): void => {
      for (let i = 0; i < seconds * 30; i += 1) v.step(1 / 30);
    };
    // Puts the player in front of a shop door. It looks at the building.
    // The street is narrow. A gap of more than 2 is inside a house.
    const face = (shop: Shop, gap: number): void => {
      const heading = shop.exitHeading + Math.PI;
      v.walker.x = shop.exit.x - Math.sin(heading) * gap;
      v.walker.z = shop.exit.z - Math.cos(heading) * gap;
      v.walker.heading = heading;
      v.step(0);
    };
    const clickAt = (x: number, y: number, z: number): boolean => {
      const ndc = new THREE.Vector3(x, y, z).project(v.camera);
      return v.click(ndc.x, ndc.y);
    };
    return { v, opened, run, face, clickAt };
  };

  it.each(shops)("walks from the square to the $id and opens it", (shop) => {
    const { v, opened, run } = setUp();
    expect(v.walkToShop(shop.id)).toBe(true);
    expect(v.walker.route.at(-1)).toEqual(shop.exit);
    expect(v.target.visible).toBe(true);
    expect(opened).toEqual([]);
    run(60);
    expect(opened).toEqual([shop.id]);
    // The town ignores a shop button while a room is open.
    expect(v.walkToShop(shop.id)).toBe(false);
  });

  it("opens the same shop again at its door, and goes on to the other shop", () => {
    const { v, opened, run } = setUp();
    v.walkToShop("salon");
    run(60);
    v.leaveRoom();
    run(1);
    expect(opened).toEqual(["salon"]);
    v.walkToShop("salon");
    run(1);
    expect(opened).toEqual(["salon", "salon"]);
    v.leaveRoom();
    v.walkToShop("clothes");
    run(60);
    expect(opened).toEqual(["salon", "salon", "clothes"]);
  });

  it("passes the salon door on the way to the clothes shop", () => {
    const { v, opened, run } = setUp();
    Object.assign(v.walker, { x: 26, z: -6 });
    expect(createTerrain(TOWN).canStand(v.walker)).toBe(true);
    expect(distance(v.walker, shops[0]!.exit)).toBeGreaterThan(TRIGGER_RADIUS);
    expect(v.walkToShop("clothes")).toBe(true);
    run(10);
    expect(opened).toEqual(["clothes"]);
  });

  it("accepts a click on a visible shop near the edge of the view", () => {
    const { v } = setUp();
    const shop = shops[1]!;
    const sign = v.scene.getObjectByName(`sign-${shop.id}`)!.position;
    const heading = Math.atan2(sign.x + 4, sign.z - 23) + 0.9;
    Object.assign(v.walker, { x: -4, z: 23, heading });
    v.step(0);
    const ndc = sign.clone().project(v.camera);
    expect(ndc.x).toBeLessThan(1);
    expect(ndc.z).toBeLessThan(1);
    expect(sign.distanceTo(v.camera.position)).toBeGreaterThan(v.camera.far);
    expect(v.click(ndc.x, ndc.y)).toBe(true);
    expect(v.walker.route.at(-1)).toEqual(shop.exit);
  });

  it("accepts a click on the roof from inside the click margin", () => {
    const { v } = setUp();
    Object.assign(v.walker, { x: 14, z: -6, heading: -Math.PI / 2 });
    v.step(0);
    const salon = shops[0]!;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(-0.95, 0), v.camera);
    const hit = ray.intersectObject(v.scene).find((h) => visible(h.object));
    expect(hit?.object.name).toBe(salon.site.id);
    expect(v.click(-0.95, 0)).toBe(true);
    expect(v.walker.route.at(-1)).toEqual(salon.exit);
  });

  it.each(shops)("walks to the $id door from its walls and sign", (shop) => {
    const { v, face, clickAt } = setUp();
    const { boundary } = shop.site;
    const sign = v.scene.getObjectByName(`sign-${shop.id}`)!.position;
    const side = {
      x: Math.cos(shop.exitHeading),
      z: -Math.sin(shop.exitHeading),
    };
    const reach = halfExtent(boundary, side);
    // The wall, the roof, the sign, and a point just beside the building.
    const beside = reach + 0.6;
    const points: [number, number, number][] = [
      [boundary.x, 2, boundary.z],
      [boundary.x, 6, boundary.z],
      [sign.x, sign.y, sign.z],
      [boundary.x + side.x * beside, 2, boundary.z + side.z * beside],
      [boundary.x - side.x * beside, 2, boundary.z - side.z * beside],
    ];
    for (const point of points) {
      face(shop, 2);
      v.walker.route = [];
      expect(clickAt(...point), String(point)).toBe(true);
      expect(v.walker.route.at(-1), String(point)).toEqual(shop.exit);
    }
  });

  it.each(shops)("makes the click box of the $id hold the model", (shop) => {
    const { v } = setUp();
    v.scene.updateMatrixWorld(true);
    const building = v.scene.getObjectByName(shop.site.id)!.parent!;
    const { boundary } = shop.site;
    const point = new THREE.Vector3();
    building.traverse((o) => {
      const corners = (o as THREE.Mesh).geometry?.attributes["position"];
      for (let i = 0; i < (corners?.count ?? 0); i += 1) {
        o.localToWorld(point.fromBufferAttribute(corners!, i));
        expect(boxContains(boundary, point, TARGET_MARGIN)).toBe(true);
        expect(point.y).toBeLessThan(TARGET_HEIGHT + building.position.y);
      }
    });
  });

  it("keeps a click on the ground in front of a shop on the ground", () => {
    const { v, face, clickAt } = setUp();
    const shop = shops[0]!;
    face(shop, 2);
    // On the street, beside the player.
    const out = {
      x: Math.sin(shop.exitHeading),
      z: Math.cos(shop.exitHeading),
    };
    const ahead = {
      x: shop.exit.x + out.x * 1.5 + out.z * 1.5,
      z: shop.exit.z + out.z * 1.5 - out.x * 1.5,
    };
    expect(clickAt(ahead.x, relief.walk(ahead), ahead.z)).toBe(true);
    expect(distance(v.walker.route.at(-1)!, ahead)).toBeLessThan(0.1);
  });

  it("gives no click to a shop that the camera view hides", () => {
    const { v, opened, run } = setUp();
    v.walkToShop("salon");
    run(60);
    v.leaveRoom();
    // The building is now between the camera and the player.
    expect(v.scene.getObjectByName(shops[0]!.site.id)!.parent!.visible).toBe(
      false,
    );
    expect(v.click(0, -0.4)).toBe(true);
    expect(v.walker.route.at(-1)).not.toEqual(shops[0]!.exit);
    run(2);
    expect(opened).toEqual(["salon"]);
  });

  it("gives no click to a shop behind a different building", () => {
    const { v } = setUp();
    const pick = createShopPicker(
      v.scene.getObjectByName("trees")!.parent as THREE.Group,
      shops,
    );
    const shop = shops[0]!.site.boundary;
    // No other building stands between this house and the salon.
    const house = TOWN.market[2]!;
    v.setOverhead(true);
    const gap = distance(house, shop);
    const way = new THREE.Vector3(shop.x - house.x, 0, shop.z - house.z);
    const ray = (back: number): THREE.Raycaster => {
      const from = new THREE.Vector3(shop.x, 2, shop.z);
      from.addScaledVector(way, -back / gap);
      return new THREE.Raycaster(from, way.clone().normalize());
    };
    expect(pick(ray(4))).toBe(shops[0]);
    expect(pick(ray(gap + 10))).toBeNull();
  });
});

describe("town view click target", () => {
  const rings = (): boolean => view.target.visible;

  it("shows the ring at the end of the route and hides it on arrival", () => {
    view.toSquare();
    view.step(0);
    expect(rings()).toBe(false);
    expect(view.click(0, -0.4)).toBe(true);
    const goal = view.walker.route.at(-1)!;
    expect(rings()).toBe(true);
    expect(view.target.position.x).toBeCloseTo(goal.x);
    expect(view.target.position.z).toBeCloseTo(goal.z);
    expect(view.target.position.y).toBeGreaterThan(relief.walk(goal));
    view.step(1 / 60);
    expect(rings()).toBe(true);
    for (let i = 0; i < 1800 && view.walker.route.length > 0; i += 1) {
      view.step(1 / 60);
    }
    expect(rings()).toBe(false);
    expect(distance(view.walker, goal)).toBeLessThan(0.01);
  });

  it("hides the ring when an arrow key cancels the walk", () => {
    view.toSquare();
    view.click(0, -0.4);
    expect(rings()).toBe(true);
    view.press("ArrowLeft", true);
    view.step(1 / 60);
    view.press("ArrowLeft", false);
    expect(rings()).toBe(false);
  });

  it("puts the ring on the deck of a bridge", () => {
    view.toSquare();
    const bridge = TOWN.crossings[0]!;
    const [deck] = deckEnds(bridge);
    Object.assign(view.walker, { route: [{ x: deck!.x, z: deck!.z }] });
    view.step(0);
    expect(view.target.position.y).toBeGreaterThan(DECK_HEIGHT);
    view.toSquare();
  });

  it("hides the ring when the character leaves a shop", () => {
    view.toSquare();
    view.click(0, -0.4);
    view.leaveRoom();
    expect(rings()).toBe(false);
  });
});

describe("town view parcels", () => {
  const ids = TOWN.parcels.map((p) => p.id);
  const sign = (id: string) => view.scene.getObjectByName(`sign-${id}`);

  it("hides the sign of an owned parcel and shows it again", () => {
    expect(ids.every((id) => sign(id))).toBe(true);
    view.setOwned([ids[1]!, ids[2]!]);
    expect(sign(ids[1]!)).toBeUndefined();
    expect(sign(ids[2]!)).toBeUndefined();
    expect(sign(ids[0]!)).toBeDefined();
    view.setOwned([ids[2]!]);
    expect(sign(ids[1]!)).toBeDefined();
    expect(sign(ids[2]!)).toBeUndefined();
    view.setOwned([]);
    expect(ids.every((id) => sign(id))).toBe(true);
  });

  it("shows strong borders only in the overhead view", () => {
    const strong = view.scene.getObjectByName("parcel-borders")!;
    view.setOverhead(true);
    expect(strong.visible).toBe(true);
    view.setOverhead(false);
    expect(strong.visible).toBe(false);
  });
});

describe("town view townspeople", () => {
  it("adds 8 to 12 townspeople that the scene draws", () => {
    const people = view.others();
    expect(people.length).toBeGreaterThanOrEqual(8);
    expect(people.length).toBeLessThanOrEqual(12);
    const named = view.scene.getObjectsByProperty("name", "character");
    // The player and each townsperson use the same character model.
    expect(named).toHaveLength(people.length + 1);
  });

  it("moves them in the scene while time passes", () => {
    const before = view.others().map((p) => `${p.x},${p.z}`);
    for (let i = 0; i < 600; i++) {
      view.step(1 / 30);
    }
    expect(view.others().map((p) => `${p.x},${p.z}`)).not.toEqual(before);
  });

  it("turns the bubbles to the camera of the same frame", () => {
    view.press("ArrowLeft", true);
    view.step(0.1);
    view.press("ArrowLeft", false);
    const bubbles: THREE.Object3D[] = [];
    view.scene.traverse((o) => {
      if (o.name === "bubble") bubbles.push(o);
    });
    expect(bubbles.length).toBeGreaterThan(0);
    for (const bubble of bubbles) {
      expect(bubble.quaternion.angleTo(view.camera.quaternion)).toBeCloseTo(0);
    }
  });

  it("keeps them still while a shop room is open", () => {
    view.visit("church");
    view.toSquare();
    const shop = buildShops(TOWN)[0]!;
    Object.assign(view.walker, { x: shop.exit.x, z: shop.exit.z });
    view.step(1 / 30);
    expect(view.roomOpen()).toBe(true);
    const before = view.others().map((p) => `${p.x},${p.z}`);
    view.step(1);
    expect(view.others().map((p) => `${p.x},${p.z}`)).toEqual(before);
  });
});
