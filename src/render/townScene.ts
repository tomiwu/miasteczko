import * as THREE from "three";
import type { Box, Point } from "../logic/geometry";
import { buildShops, type ShopId } from "../logic/shops";
import {
  DOOR_GAP,
  inRiver,
  type Landmark,
  type TownMap,
} from "../logic/townMap";

const OUTLINE = new THREE.MeshBasicMaterial({
  color: 0x3c2a4d,
  side: THREE.BackSide,
});
const OUTLINE_SCALE = 1.05;
export const DECK_HEIGHT = 0.2;
export const HOUSE_COLORS = [0xffd6e0, 0xd6f0ff, 0xfff3b8, 0xe2d4f5, 0xd4f5e0];
const ROOF_COLORS = [0xe8907a, 0xb89be0, 0xf2b880];
// Overhead marks sit above every roof. They use flat colors with no shading.
export const MARK_HOUSE = 0xff2f7d;
export const MARK_PLOT = 0xffb000;
const MARK_HEIGHT = 16;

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

// A roof. Four sides give a pyramid. Three sides give a gable along u.
function roof(
  box: Box,
  base: number,
  height: number,
  color: number,
  parent: THREE.Object3D,
): THREE.Mesh {
  const reach = Math.hypot(box.hu, box.hv);
  const geometry = new THREE.ConeGeometry(reach * 1.1, height, 4, 1);
  const mesh = outlined(geometry, color, parent);
  mesh.position.set(box.x, base + height / 2, box.z);
  mesh.rotation.y = -box.a + Math.PI / 4;
  return mesh;
}

// A gable roof along the long axis of a box.
function gable(
  box: Box,
  base: number,
  height: number,
  color: number,
  parent: THREE.Object3D,
): THREE.Mesh {
  const radius = box.hv * 1.15;
  const geometry = new THREE.CylinderGeometry(radius, radius, box.hu * 2.1, 3)
    .rotateZ(Math.PI / 2)
    .rotateX(-Math.PI / 2)
    .scale(1, height / (radius * 1.5), 1);
  const mesh = outlined(geometry, color, parent);
  mesh.position.set(
    box.x,
    base + (height / (radius * 1.5)) * (radius / 2),
    box.z,
  );
  mesh.rotation.y = -box.a;
  return mesh;
}

function tower(
  box: Box,
  height: number,
  cap: number,
  group: THREE.Group,
): void {
  const radius = box.hu * 1.15;
  const body = outlined(
    new THREE.CylinderGeometry(radius, radius, height, 8),
    0xc8705f,
    group,
  );
  body.position.set(box.x, height / 2, box.z);
  const top = outlined(new THREE.ConeGeometry(radius * 1.2, 3, 8), cap, group);
  top.position.set(box.x, height + 1.5, box.z);
}

const LANDMARK_BUILDERS: Record<
  Landmark["id"],
  (parts: readonly Box[], group: THREE.Group) => void
> = {
  church([body], group) {
    block(body as Box, 4.5, 0xd48a7a, group);
    gable(body as Box, 4.5, 4, 0x7c7a8c, group);
  },
  tower([body], group) {
    block(body as Box, 12, 0xfaf6f0, group);
    const cap = outlined(new THREE.ConeGeometry(2.4, 4, 8), 0x4a4458, group);
    cap.position.set((body as Box).x, 14, (body as Box).z);
  },
  townhall([body], group) {
    block(body as Box, 4.5, 0xf7e6c4, group);
    roof(body as Box, 4.5, 2.5, 0xd98a7a, group);
  },
  castle([body, round], group) {
    block(body as Box, 6, 0xc8705f, group);
    gable(body as Box, 6, 3.5, 0xe07a5f, group);
    tower(round as Box, 9, 0x4a4458, group);
  },
  thermal([body], group) {
    block(body as Box, 3, 0xa8dcea, group);
    const band = flat(body as Box, 0xffb37a, 3.1, 0.2);
    group.add(band);
    roof({ ...(body as Box), hu: 5, hv: 5 }, 3.2, 3, 0xd9f4fb, group);
  },
};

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
    group.add(sign);
  }
}

function buildHouse(box: Box, index: number, group: THREE.Group): void {
  block(box, 3, HOUSE_COLORS[index % HOUSE_COLORS.length] as number, group);
  roof(box, 3, 2.2, ROOF_COLORS[index % ROOF_COLORS.length] as number, group);
}

// Trees are cones on trunks. Instancing keeps the number of draw calls small.
function buildTrees(points: readonly Point[]): THREE.Group {
  const group = new THREE.Group();
  const kinds: [THREE.BufferGeometry, THREE.Material, number, number][] = [
    [
      new THREE.ConeGeometry(1.7, 4.5, 6),
      new THREE.MeshToonMaterial({ color: 0x8fcf9a }),
      3.6,
      1,
    ],
    [new THREE.ConeGeometry(1.7, 4.5, 6), OUTLINE, 3.6, 1.12],
    [
      new THREE.CylinderGeometry(0.3, 0.4, 1.6, 5),
      new THREE.MeshToonMaterial({ color: 0xb98b63 }),
      0.8,
      1,
    ],
  ];
  for (const [geometry, material, y, scale] of kinds) {
    const mesh = new THREE.InstancedMesh(geometry, material, points.length);
    points.forEach((p, i) => {
      const matrix = new THREE.Matrix4().makeScale(scale, scale, scale);
      mesh.setMatrixAt(i, matrix.setPosition(p.x, y, p.z));
    });
    group.add(mesh);
  }
  return group;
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

// The ground, the river and the paths have no outline.
function buildGround(map: TownMap): THREE.Group {
  const group = new THREE.Group();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2),
    new THREE.MeshToonMaterial({ color: 0xc9eebc }),
  );
  group.add(ground);
  group.add(flat(map.park, 0xb0dfa5, 0.01));
  group.add(buildRiver(map));
  group.add(flat(map.beach, 0xf7e3a8, 0.03));
  group.add(flat(map.square, 0xf3dfc0, 0.03));
  for (const street of map.streets) {
    group.add(flat(street.box, 0xf6ecd8, 0.03));
  }
  return group;
}

function buildCrossings(map: TownMap, group: THREE.Group): void {
  map.crossings.forEach((crossing, i) => {
    block(crossing.deck, DECK_HEIGHT, i === 0 ? 0xc9a27a : 0xbdb6c9, group);
  });
  block(map.castleApproach, DECK_HEIGHT, 0xb98b63, group);
}

export function buildTownScene(map: TownMap): THREE.Group {
  const group = new THREE.Group();
  group.add(buildGround(map));
  buildCrossings(map, group);
  for (const landmark of map.landmarks) {
    LANDMARK_BUILDERS[landmark.id](landmark.parts, group);
    buildDoor(landmark.parts[0]!, landmark.door, group);
  }
  map.sites
    .filter((site) => site.type === "house")
    .forEach((site, i) => {
      buildHouse(site.boundary, i, group);
      buildDoor(site.boundary, site.door, group);
    });
  buildShopSigns(map, group);
  for (const pool of map.pools) {
    block(pool, 0.3, 0x5cc8e8, group);
  }
  group.add(buildTrees([...map.trees, ...ringPoints(map)]));
  return group;
}

// A flat colored slab. It is drawn above the roofs for the overhead view.
function mark(box: Box, color: number): THREE.Mesh {
  const mesh = flat(box, color, MARK_HEIGHT, 0.2);
  mesh.material = new THREE.MeshBasicMaterial({ color });
  return mesh;
}

// A line on the ground between two points, as a thin slab.
function segment(from: Point, to: Point, color: number): THREE.Mesh {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const box: Box = {
    x: (from.x + to.x) / 2,
    z: (from.z + to.z) / 2,
    hu: length / 2,
    hv: 0.5,
    a: Math.atan2(to.z - from.z, to.x - from.x),
  };
  return mark(box, color);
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
      .forEach((p, i) => group.add(segment(path[i] as Point, p, color)));
  }
  return group;
}
