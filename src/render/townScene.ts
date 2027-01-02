import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  boxesOverlap,
  distance,
  halfExtent,
  strip,
  type Box,
  type Point,
} from "../logic/geometry";
import { buildShops, type ShopId } from "../logic/shops";
import { banksAt } from "../logic/river";
import { DOOR_GAP, inRiver, solidBoxes, type TownMap } from "../logic/townMap";
import { house, landmarks, model, parcelSign } from "./models";
import type { Parcel } from "../logic/parcels";

const OUTLINE = new THREE.MeshBasicMaterial({
  color: 0x3c2a4d,
  side: THREE.BackSide,
});
const OUTLINE_SCALE = 1.05;
export const DECK_HEIGHT = 0.2;
// Overhead marks use flat colors with no shading.
export const MARK_HOUSE = 0xff2f7d;
export const MARK_PLOT = 0xffb000;

// Soft borders show in the play view. Strong borders show in the overhead view.
const BORDERS = [
  { width: 0.14, color: 0xffffff, opacity: 0.5 },
  { width: 0.7, color: 0x4b2fd0, opacity: 0.9 },
] as const;
const BORDER_HEIGHT = 0.08;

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

// The player can stand below the crown.
const CROWN = 3.9;
const treeHeight = (i: number): number => 0.85 + (i % 5) * 0.12;

function buildTrees(points: readonly Point[]): THREE.Group {
  const group = new THREE.Group();
  const crown = new THREE.IcosahedronGeometry(CROWN);
  crown.computeVertexNormals();
  const light = new THREE.Float32BufferAttribute(
    new Float32Array(crown.attributes.position!.count * 3),
    3,
  );
  for (let i = 0; i < light.count; i++) {
    const v = 0.93 + crown.attributes.position!.getY(i) * 0.16;
    light.setXYZ(i, v * v, v, v);
  }
  crown.setAttribute("color", light);
  const leaves = [
    0x52aa74, 0xb6da61, 0x7ac459, 0x409d78, 0x94cf67, 0x78b350, 0x5aba85,
  ];
  const kinds: [THREE.BufferGeometry, THREE.Material, number][] = [
    [crown, new THREE.MeshToonMaterial({ vertexColors: true }), 6.3],
    [
      new THREE.CylinderGeometry(0.24, 0.42, 4.2, 4, 1, true),
      new THREE.MeshToonMaterial({ color: 0x95614a }),
      2.1,
    ],
  ];
  for (const [geometry, material, y] of kinds) {
    const mesh = new THREE.InstancedMesh(geometry, material, points.length);
    points.forEach((p, i) => {
      const h = treeHeight(i);
      const matrix = new THREE.Matrix4()
        .makeRotationY(i * 2.4)
        .scale(new THREE.Vector3(1, h, 1));
      mesh.setMatrixAt(i, matrix.setPosition(p.x, y * h, p.z));
      if (geometry === crown) {
        const index = (i * 13 + Math.floor(i / 5)) % leaves.length;
        mesh.setColorAt(i, new THREE.Color(leaves[index]));
      }
    });
    mesh.computeBoundingSphere();
    mesh.userData["matrices"] = mesh.instanceMatrix.clone();
    mesh.userData["colors"] = mesh.instanceColor?.clone();
    group.add(mesh);
  }
  return group;
}

// Send only the trees in view to the GPU. Keep the line to the player clear.
function hideTrees(
  trees: THREE.Object3D,
  points: readonly Point[],
  line?: Box,
  view?: THREE.Frustum,
): void {
  const bounds = new THREE.Sphere(new THREE.Vector3(), 7.5);
  const visible: number[] = [];
  points.forEach(({ x, z }, i) => {
    bounds.center.set(x, 6, z);
    if (view && !view.intersectsSphere(bounds)) return;
    if (line && boxesOverlap({ x, z, hu: CROWN, hv: CROWN, a: 0 }, line))
      return;
    visible.push(i);
  });
  for (const mesh of trees.children as THREE.InstancedMesh[]) {
    mesh.count = visible.length;
    const copy = (
      target: THREE.BufferAttribute,
      source: THREE.BufferAttribute,
    ) => {
      visible.forEach((from, to) => target.copyAt(to, source, from));
      target.needsUpdate = true;
    };
    copy(mesh.instanceMatrix, mesh.userData["matrices"]);
    if (mesh.instanceColor) copy(mesh.instanceColor, mesh.userData["colors"]);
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

// Merge fixed ground details once. Software renderers can draw each instance separately.
function plane(width: number, depth: number) {
  return new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
}

// The water between the two banks.
function buildRiver(map: TownMap): THREE.Mesh {
  const west = map.river.map((row) => new THREE.Vector2(row.west, -row.z));
  const east = map.river.map((row) => new THREE.Vector2(row.east, -row.z));
  const shape = new THREE.Shape([...west, ...east.reverse()]);
  const mesh = new THREE.Mesh(
    new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2),
    new THREE.MeshToonMaterial({ color: 0x43addb }),
  );
  mesh.position.y = 0.06;
  const ripples = Array.from({ length: 350 }, (_, i) => {
    const z = map.bounds.minZ + i * 0.67;
    const { west, east } = banksAt(map.river, z);
    const x = west + 1 + (east - west - 2) * ((i * 0.618) % 1);
    return plane(0.5 + (i % 3) * 0.6, 0.14).translate(x, 0.01, z);
  });
  mesh.add(
    new THREE.Mesh(
      mergeGeometries(ripples),
      new THREE.MeshToonMaterial({ color: 0x92e2ef }),
    ),
  );
  return mesh;
}

// Draw soft ground shadows in one call. The sun is on the southwest side.
function shade(map: TownMap, trees: Point[]) {
  const data = new Uint8Array(32 * 32 * 4).fill(255);
  for (let i = 0; i < 1024; i++) {
    const r = Math.hypot((i % 32) - 15.5, Math.floor(i / 32) - 15.5);
    data[i * 4 + 3] = Math.min(88, Math.max(0, (15.5 - r) * 14));
  }
  const texture = new THREE.DataTexture(data, 32, 32);
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const boxes = [
    ...trees.map((p) => ({ ...p, hu: 3.7, hv: 3.7, a: 0 })),
    ...solidBoxes({ ...map, trees: [] }),
  ];
  const shadows = boxes.map(({ x, z, hu, hv, a }) =>
    plane(hu * 2.7 + 1.3, hv * 2.7 + 1.3)
      .rotateY(-a)
      .translate(x + hu * 0.35, 0.075, z - hv * 0.46),
  );
  return new THREE.Mesh(
    mergeGeometries(shadows),
    new THREE.MeshToonMaterial({
      map: texture,
      color: 0x493654,
      transparent: true,
      depthWrite: false,
    }),
  );
}

function paving(b: Box) {
  const colors = [0xffdbb2, 0xffe3bf, 0xffd7ae, 0xffe7cc];
  const parts = Array.from({ length: 700 }, (_, i) => {
    const x = (i % 20) - 9.5;
    const z = Math.floor(i / 20) - 17;
    const border = Math.abs(x) === 8.5 || Math.abs(z) === 16;
    const c = border ? 0xe79977 : colors[(i * 7 + Math.floor(i / 13)) % 4];
    const tile = plane(1.46, 0.96).translate(1.5 * x, 0, z);
    const rgb = new THREE.Color(c).toArray();
    return tile.setAttribute(
      "color",
      new THREE.Float32BufferAttribute([...rgb, ...rgb, ...rgb, ...rgb], 3),
    );
  });
  const tiles = new THREE.Mesh(
    mergeGeometries(parts),
    new THREE.MeshToonMaterial({ vertexColors: true }),
  );
  tiles.scale.set(b.hu / 15, 1, b.hv / 17.5);
  tiles.position.set(b.x, 0.065, b.z);
  tiles.rotation.y = -b.a;
  return tiles;
}

// The ground, the river and the paths have no outline.
function buildGround(map: TownMap): THREE.Group {
  const group = new THREE.Group();
  // Draw the ground after the buildings. Skip the pixels they cover.
  group.renderOrder = 1;
  const ground = new THREE.Mesh(
    plane(2000, 2000),
    new THREE.MeshToonMaterial({ color: 0x9dd67c }),
  );
  ground.renderOrder = 1;
  group.add(ground);
  group.add(flat(map.park, 0x85c87a, 0.01));
  group.add(buildRiver(map));
  group.add(flat(map.beach, 0xf7e3a8, 0.03));
  group.add(paving(map.square), flat(map.square, 0xe7b996, 0.03));
  for (const path of map.paths) group.add(flat(path, 0xf6dfb6, 0.023));
  const patio = map.protectedAreas.find((a) => a.id === "thermal-park")!;
  group.add(flat(patio.box, 0xffdfb4, 0.019));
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

// Four thin strips around a parcel. They lie just outside its box.
function ring(box: Box, width: number): THREE.BufferGeometry[] {
  const cos = Math.cos(box.a);
  const sin = Math.sin(box.a);
  const at = (u: number, v: number, length: number, across: boolean) =>
    plane(across ? width : length, across ? length : width)
      .rotateY(-box.a)
      .translate(
        box.x + cos * u - sin * v,
        BORDER_HEIGHT,
        box.z + sin * u + cos * v,
      );
  const side = width / 2;
  const long = box.hu * 2 + width * 2;
  return [-1, 1].flatMap((s) => [
    at(0, s * (box.hv + side), long, false),
    at(s * (box.hu + side), 0, box.hv * 2, true),
  ]);
}

// One soft mesh and one strong mesh. Only one of them shows at a time.
function buildParcelBorders(parcels: readonly Parcel[]): THREE.Group {
  const group = new THREE.Group();
  group.name = "parcel-borders";
  BORDERS.forEach(({ width, color, opacity }, i) => {
    const mesh = new THREE.Mesh(
      mergeGeometries(parcels.flatMap((p) => ring(p.box, width))),
      new THREE.MeshToonMaterial({
        color,
        opacity,
        transparent: true,
        depthWrite: false,
        // From above, the strong borders show through the trees.
        depthTest: i === 0,
      }),
    );
    mesh.visible = i === 0;
    group.add(mesh);
  });
  return group;
}

// Shows the strong borders in the overhead view, and the soft borders in play.
export function showStrongBorders(town: THREE.Object3D, strong: boolean) {
  const borders = town.getObjectByName("parcel-borders")!;
  borders.children.forEach((mesh, i) => (mesh.visible = strong === (i === 1)));
}

export const signName = (id: string): string => `sign-${id}`;

// A sign stands outside the front of each parcel, near a corner. It never blocks
// the access point in the middle of the front.
function buildParcelSign(parcel: Parcel): THREE.Mesh {
  const { box, access } = parcel;
  const length = distance(access, box);
  const front = {
    x: (access.x - box.x) / length,
    z: (access.z - box.z) / length,
  };
  const side = { x: -front.z, z: front.x };
  const out = halfExtent(box, front) + 0.12;
  // A small parcel has its sign at the corner, so the door stays free.
  const along = Math.max(1.5, halfExtent(box, side) - 1.4);
  const sign = parcelSign(
    {
      hu: 0,
      hv: 0,
      a: -Math.atan2(front.x, front.z),
      x: box.x + front.x * out + side.x * along,
      z: box.z + front.z * out + side.z * along,
    },
    parcel.price,
    signName(parcel.id),
  );
  // The view hides a sign that stands between the camera and the player.
  const { x, z } = sign.position;
  sign.userData["solids"] = [{ x, z, hu: 1.4, hv: 0.3, a: -sign.rotation.y }];
  sign.userData["decor"] = true;
  return sign;
}

// Borders for all parcels. A sign for each free parcel.
function addParcelMarks(group: THREE.Group, parcels: readonly Parcel[]) {
  group.add(buildParcelBorders(parcels));
  for (const parcel of parcels.filter((p) => p.owner === null)) {
    group.add(buildParcelSign(parcel));
  }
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

const CLOSE = 5;

// Hide each building and tree on the line from the player to the camera.
// Without a line, show them all.
export function hideBlockers(
  town: THREE.Group,
  line?: Box,
  view?: THREE.Frustum,
): void {
  const trees = town.getObjectByName("trees")!;
  hideTrees(trees, trees.userData["points"] as readonly Point[], line, view);
  const close = line && besideCamera(line);
  for (const child of town.children) {
    const solids = (child.userData["solids"] ?? []) as readonly Box[];
    const areas = child.userData["decor"] ? [line, close] : [line];
    child.visible = !areas.some(
      (area) => area && solids.some((box) => boxesOverlap(box, area)),
    );
  }
}

// The line ends at the camera. Small items in this area look too large.
function besideCamera(line: Box): Box {
  return {
    ...line,
    x: line.x + line.hu * Math.cos(line.a),
    z: line.z + line.hu * Math.sin(line.a),
    hu: CLOSE,
    hv: CLOSE,
  };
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
  addParcelMarks(group, map.parcels);
  const add = (box: Box, mesh: THREE.Mesh) => {
    mesh.userData["solids"] = [box];
    group.add(mesh);
  };
  map.market.forEach((b, i) => add(b, house(b, i, "market")));
  const addDecor = (box: Box, mesh: THREE.Mesh) => {
    mesh.userData["decor"] = true;
    add(box, mesh);
  };
  for (const { box, kind } of map.furniture) addDecor(box, model(box, kind));
  for (const bed of map.gardens)
    addDecor({ ...bed, hu: 2, hv: 2 }, model(bed, "garden"));
  for (const pool of map.pools) group.add(model(pool, "pool"));
  add(map.pools[1]!, model(map.pools[1]!, "slide"));
  const points = [...map.trees, ...ringPoints(map)];
  const trees = buildTrees(points);
  trees.name = "trees";
  trees.userData["points"] = points;
  group.add(trees, shade(map, points));
  return group;
}

// Draw last at ground level. Height changes the position in a perspective view.
function mark(box: Box, color: number): THREE.Mesh {
  const mesh = flat(box, color, 0);
  mesh.material = new THREE.MeshBasicMaterial({ color, depthTest: false });
  return mesh;
}

// Marks for the overhead test view only. The play view never shows them.
// A house and a plot have different colors. Each route runs from the square to a door.
export function buildOverheadMarks(
  map: TownMap,
  routes: ReadonlyMap<string, Point[]>,
): THREE.Group {
  const group = new THREE.Group();
  // Three.js sorts groups before it sorts the meshes in each group.
  group.renderOrder = 2;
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
