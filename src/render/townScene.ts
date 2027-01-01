import * as THREE from "three";
import {
  boxesOverlap,
  sidePoint,
  type Box,
  type Point,
} from "../logic/geometry";
import { buildShops, type ShopId } from "../logic/shops";
import { DOOR_GAP, inRiver, type TownMap } from "../logic/townMap";
import { house, landmarks, model } from "./models";

const OUTLINE = new THREE.MeshBasicMaterial({
  color: 0x3c2a4d,
  side: THREE.BackSide,
});
const OUTLINE_SCALE = 1.05;
export const DECK_HEIGHT = 0.2;
// Overhead marks use flat colors with no shading.
export const MARK_HOUSE = 0xff2f7d;
export const MARK_PLOT = 0xffb000;

// A flat shape on the ground. It has no outline.
function flat(box: Box, color: number, y: number, h = 0.04): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(box.hu * 2, h, box.hv * 2),
    new THREE.MeshToonMaterial({ color }),
  );
  mesh.position.set(box.x, y, box.z);
  mesh.rotation.y = -box.a;
  return mesh;
}

// A toon mesh with a dark outline. The outline is a larger shell that shows its back.
function outlined(
  geometry: THREE.BufferGeometry,
  color: number,
  parent: THREE.Object3D,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshToonMaterial({ color }));
  const shell = new THREE.Mesh(geometry, OUTLINE);
  shell.scale.setScalar(OUTLINE_SCALE);
  mesh.add(shell);
  parent.add(mesh);
  return mesh;
}

// A block that stands on the ground inside a box.
function block(
  box: Box,
  height: number,
  color: number,
  parent: THREE.Object3D,
) {
  const mesh = outlined(
    new THREE.BoxGeometry(box.hu * 2, height, box.hv * 2),
    color,
    parent,
  );
  mesh.position.set(box.x, height / 2, box.z);
  mesh.rotation.y = -box.a;
  return mesh;
}

// The map gives the point where the character stands outside the door.
function buildDoor(box: Box, door: Point, group: THREE.Group): void {
  const a = Math.atan2(door.z - box.z, door.x - box.x);
  const frame = {
    x: door.x - DOOR_GAP * Math.cos(a),
    z: door.z - DOOR_GAP * Math.sin(a),
    a,
    hu: 0.06,
    hv: 0.86,
  };
  block(frame, 2.55, 0xfff3d6, group);
  const panel = block({ ...frame, hu: 0.09, hv: 0.68 }, 2.35, 0x895473, group);
  panel.name = "door";
  const knob = outlined(new THREE.SphereGeometry(0.08, 6, 4), 0xffce69, panel);
  knob.position.set(0.11, -0.1, 0.44);
}

// A round sign above a shop door. Its picture is a shape, not text.
// The salon shows scissors. The clothes shop shows a shirt.
const SIGN_HEIGHT = 3.9;
const SIGN_PICTURES: Record<ShopId, (sign: THREE.Group) => void> = {
  salon(sign) {
    for (const turn of [0.4, -0.4]) {
      const blade = outlined(
        new THREE.BoxGeometry(0.22, 1.5, 0.1),
        0xffffff,
        sign,
      );
      blade.position.z = 0.12;
      blade.rotation.z = turn;
    }
    for (const x of [-0.42, 0.42]) {
      const ring = outlined(
        new THREE.TorusGeometry(0.22, 0.07, 6, 10),
        0xffffff,
        sign,
      );
      ring.position.set(x, -0.62, 0.12);
    }
  },
  clothes(sign) {
    const body = outlined(new THREE.BoxGeometry(0.8, 1, 0.1), 0xffffff, sign);
    body.position.z = 0.12;
    for (const side of [-1, 1]) {
      const sleeve = outlined(
        new THREE.BoxGeometry(0.6, 0.3, 0.1),
        0xffffff,
        sign,
      );
      sleeve.position.set(side * 0.62, 0.38, 0.12);
      sleeve.rotation.z = side * -0.5;
    }
  },
};
const SIGN_COLORS: Record<ShopId, number> = {
  salon: 0xff8fb1,
  clothes: 0x7ec8e8,
};

function buildShopSigns(map: TownMap, group: THREE.Group): void {
  for (const shop of buildShops(map)) {
    const { boundary } = shop.site;
    const out = { x: shop.exit.x - boundary.x, z: shop.exit.z - boundary.z };
    const sign = new THREE.Group();
    sign.name = `sign-${shop.id}`;
    outlined(
      new THREE.CylinderGeometry(1.2, 1.2, 0.15, 16).rotateX(Math.PI / 2),
      SIGN_COLORS[shop.id],
      sign,
    );
    SIGN_PICTURES[shop.id](sign);
    sign.position.set(shop.exit.x, SIGN_HEIGHT, shop.exit.z);
    sign.rotation.y = Math.atan2(out.x, out.z);
    group.getObjectByName(shop.site.id)!.parent!.add(sign);
  }
}

// Trees are cones on trunks. Instancing keeps the number of draw calls small.
// The crown is wider than the solid trunk. The player can stand below it.
const CROWN = 2.3;
const treeHeight = (i: number): number => 1 + (i % 5) * 0.13;

function buildTrees(points: readonly Point[]): THREE.Group {
  const group = new THREE.Group();
  const kinds: [THREE.BufferGeometry, THREE.Material, number, number][] = [
    [new THREE.ConeGeometry(CROWN, 5, 7), new THREE.MeshToonMaterial(), 3.6, 1],
    [new THREE.ConeGeometry(CROWN, 5, 7), OUTLINE, 3.6, 1.04],
    [
      new THREE.CylinderGeometry(0.3, 0.4, 1.6, 5),
      new THREE.MeshToonMaterial({ color: 0xb98b63 }),
      0.8,
      1,
    ],
  ];
  for (const [geometry, material, y, scale] of kinds) {
    const mesh = new THREE.InstancedMesh(geometry, material, points.length);
    mesh.userData["y"] = y;
    points.forEach((p, i) => {
      const h = treeHeight(i);
      const matrix = new THREE.Matrix4().makeScale(scale, scale * h, scale);
      mesh.setMatrixAt(i, matrix.setPosition(p.x, y * h, p.z));
      if (scale === 1 && y > 1) {
        mesh.setColorAt(
          i,
          new THREE.Color([0x62bd92, 0xb1da72, 0x86d782][i % 3]),
        );
      }
    });
    group.add(mesh);
  }
  return group;
}

// Move each tree on the line below the ground. Put the other trees back.
function hideTrees(
  trees: THREE.Object3D,
  points: readonly Point[],
  line?: Box,
): void {
  const hidden = points.map(
    ({ x, z }) =>
      line !== undefined &&
      boxesOverlap({ x, z, hu: CROWN, hv: CROWN, a: 0 }, line),
  );
  for (const mesh of trees.children as THREE.InstancedMesh[]) {
    const y = mesh.userData["y"] as number;
    hidden.forEach((hide, i) => {
      // Item 13 of a matrix is the height.
      mesh.instanceMatrix.array[i * 16 + 13] = hide ? -50 : y * treeHeight(i);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}

// Decor trees stand outside the walkable area. They close the edge of the town.
function ringPoints(map: TownMap): Point[] {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  const points: Point[] = [];
  for (let x = minX - 4; x <= maxX + 4; x += 7) {
    points.push({ x, z: minZ - 4 }, { x, z: maxZ + 4 });
  }
  for (let z = minZ - 4; z <= maxZ + 4; z += 7) {
    points.push({ x: minX - 4, z }, { x: maxX + 4, z });
  }
  return points.filter((p) => !inRiver(map, p));
}

// The water between the two banks.
function buildRiver(map: TownMap): THREE.Mesh {
  const west = map.river.map((row) => new THREE.Vector2(row.west, -row.z));
  const east = map.river.map((row) => new THREE.Vector2(row.east, -row.z));
  const shape = new THREE.Shape([...west, ...east.reverse()]);
  const mesh = new THREE.Mesh(
    new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2),
    new THREE.MeshToonMaterial({ color: 0x8fd3f0 }),
  );
  mesh.position.y = 0.04;
  return mesh;
}

function paving(b: Box) {
  const tiles = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.46, 0.96).rotateX(-Math.PI / 2),
    new THREE.MeshToonMaterial(),
    700,
  );
  const colors = [0xffdbb2, 0xffe3bf, 0xffd7ae, 0xffe7cc];
  for (let i = 0; i < tiles.count; i++) {
    const x = (i % 20) - 9.5;
    const z = Math.floor(i / 20) - 17;
    const border = Math.abs(x) === 8.5 || Math.abs(z) === 16;
    const c = border ? 0xe79977 : colors[(i * 7 + Math.floor(i / 13)) % 4];
    tiles.setColorAt(i, new THREE.Color(c));
    tiles.setMatrixAt(i, new THREE.Matrix4().makeTranslation(1.5 * x, 0, z));
  }
  tiles.scale.set(b.hu / 15, 1, b.hv / 17.5);
  tiles.position.set(b.x, 0.065, b.z);
  tiles.rotation.y = -b.a;
  return tiles;
}

// The ground, the river and the paths have no outline.
function buildGround(map: TownMap): THREE.Group {
  const group = new THREE.Group();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2),
    new THREE.MeshToonMaterial({ color: 0xc9eebc }),
  );
  // Draw the grass after the buildings and paths. Skip the pixels they cover.
  ground.renderOrder = 1;
  group.add(ground);
  group.add(flat(map.park, 0xb0dfa5, 0.01));
  group.add(buildRiver(map));
  group.add(flat(map.beach, 0xf7e3a8, 0.03));
  group.add(flat(map.square, 0xe7b996, 0.03), paving(map.square));
  const path = (a: Point, b: Point) =>
    group.add(flat(strip(a, b, 2), 0xf6ecd8, 0.023));
  const west = sidePoint(map.crossings[0]!.deck, "W", -1);
  const door = (id: string) => map.landmarks.find((l) => l.id === id)!.door;
  path(west, map.castleApproach);
  path(west, door("thermal"));
  path(map.square, door("tower"));
  const patio = map.protectedAreas.find((a) => a.id === "thermal-park")!;
  group.add(flat(patio.box, 0xffdfb4, 0.02));
  for (const street of map.streets) {
    group.add(flat(street.box, 0xf6ecd8, 0.03));
  }
  return group;
}

function buildCrossings(map: TownMap, group: THREE.Group): void {
  map.crossings.forEach((crossing, i) => {
    block(crossing.deck, DECK_HEIGHT, i === 0 ? 0xc9a27a : 0xbdb6c9, group);
  });
  group.add(model(map.castleApproach, "bridge"));
}

// Keep a building, its door and its sign in one group. The view can hide it.
function building(
  solids: readonly Box[],
  door: Point,
  parent: THREE.Group,
  ...models: THREE.Mesh[]
): void {
  const group = new THREE.Group();
  group.userData["solids"] = solids;
  group.add(...models);
  buildDoor(solids[0]!, door, group);
  parent.add(group);
}

// Hide each building and tree on the line from the player to the camera.
// Without a line, show them all.
export function hideBlockers(town: THREE.Group, line?: Box): void {
  const trees = town.getObjectByName("trees")!;
  hideTrees(trees, trees.userData["points"] as readonly Point[], line);
  for (const child of town.children) {
    const solids = (child.userData["solids"] ?? []) as readonly Box[];
    child.visible = !line || !solids.some((box) => boxesOverlap(box, line));
  }
}

export function buildTownScene(map: TownMap): THREE.Group {
  const group = new THREE.Group();
  group.add(buildGround(map));
  buildCrossings(map, group);
  for (const landmark of map.landmarks) {
    const models = landmarks[landmark.id].map((name, i) =>
      model(landmark.parts[i]!, name),
    );
    building(landmark.parts, landmark.door, group, ...models);
  }
  map.sites
    .filter((site) => site.type === "house")
    .forEach((site, i) => {
      const b = site.boundary;
      building([b], site.door, group, house(b, i, site.id));
    });
  buildShopSigns(map, group);
  map.market.forEach((b, i) => {
    const door = sidePoint(b, "S", DOOR_GAP);
    building([b], door, group, house(b, i, "market"));
  });
  for (const bed of map.gardens) group.add(model(bed, "garden"));
  for (const pool of map.pools) group.add(model(pool, "pool"));
  group.add(model(map.pools[1]!, "slide"));
  const points = [...map.trees, ...ringPoints(map)];
  const trees = buildTrees(points);
  trees.name = "trees";
  trees.userData["points"] = points;
  group.add(trees);
  return group;
}

// Draw last at ground level. Height changes the position in a perspective view.
function mark(box: Box, color: number): THREE.Mesh {
  const mesh = flat(box, color, 0);
  mesh.material = new THREE.MeshBasicMaterial({ color, depthTest: false });
  mesh.renderOrder = 2;
  return mesh;
}

// A line on the ground between two points, as a thin slab.
export function strip(from: Point, to: Point, hv: number): Box {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  return {
    x: (from.x + to.x) / 2,
    z: (from.z + to.z) / 2,
    hu: length / 2,
    hv,
    a: Math.atan2(to.z - from.z, to.x - from.x),
  };
}

// Marks for the overhead test view only. The play view never shows them.
// A house and a plot have different colors. Each route runs from the square to a door.
export function buildOverheadMarks(
  map: TownMap,
  routes: ReadonlyMap<string, Point[]>,
): THREE.Group {
  const group = new THREE.Group();
  for (const site of map.sites) {
    const color = site.type === "house" ? MARK_HOUSE : MARK_PLOT;
    group.add(mark(site.boundary, color));
    const door: Box = {
      x: site.door.x,
      z: site.door.z,
      hu: 1.2,
      hv: 1.2,
      a: 0,
    };
    group.add(mark(door, color));
    const path = [map.spawn, ...(routes.get(site.id) ?? [])];
    path
      .slice(1)
      .forEach((p, i) => group.add(mark(strip(path[i]!, p, 0.5), color)));
  }
  return group;
}
