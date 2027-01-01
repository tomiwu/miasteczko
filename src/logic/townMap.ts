import {
  boxContains,
  sidePoint,
  sideNormal,
  type Box,
  type Point,
  type Side,
} from "./geometry";
import { banksAt, buildRiver, type BankRow } from "./river";

// One scale for the whole town. One world unit is 1 / SCALE metres.
export const SCALE = 0.5;
// The character is a circle. Its radius keeps it off walls and the river.
export const CHARACTER_RADIUS = 0.45;
export const DOOR_GAP = 0.8;
const STREET_HALF = 2.5;
// Home sites stay this far from the two ends of each bridge, in metres.
const BRIDGE_ENTRANCE = 10;

// Real positions come from docs/concept/town-layout.md and its PNG map.
// The origin is the brick church. East and north are in metres.
const rad = (degrees: number): number => (degrees * Math.PI) / 180;

function world(east: number, north: number): Point {
  return { x: east * SCALE, z: -north * SCALE };
}

// A box from real metres. The angle runs from east toward north.
function metres(
  east: number,
  north: number,
  length: number,
  width: number,
  degrees: number,
): Box {
  const { x, z } = world(east, north);
  return {
    x,
    z,
    hu: (length * SCALE) / 2,
    hv: (width * SCALE) / 2,
    a: -rad(degrees),
  };
}

export type LandmarkKind =
  "church" | "tower" | "townhall" | "castle" | "thermal";
export type SiteType = "house" | "plot";

export interface Landmark {
  readonly id: LandmarkKind;
  // The first part is the main body. Other parts are also solid.
  readonly parts: readonly Box[];
  readonly door: Point;
}

export interface Crossing {
  readonly id: "pedestrian" | "road";
  readonly deck: Box;
}

export interface Street {
  readonly id: string;
  readonly box: Box;
}

export interface Site {
  readonly id: string;
  readonly type: SiteType;
  readonly street: string;
  readonly boundary: Box;
  readonly door: Point;
}

export interface TownMap {
  readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  // The banks from north to south.
  readonly river: readonly BankRow[];
  readonly crossings: readonly Crossing[];
  readonly landmarks: readonly Landmark[];
  readonly streets: readonly Street[];
  readonly sites: readonly Site[];
  readonly square: Box;
  readonly market: readonly Box[];
  readonly gardens: readonly Box[];
  readonly beach: Box;
  readonly park: Box;
  readonly pools: readonly Box[];
  // The wooden bridge to the castle door. It does not cross the river.
  readonly castleApproach: Box;
  readonly trees: readonly Box[];
  // Areas that a home site must not touch. The river is a separate check.
  readonly protectedAreas: readonly { id: string; box: Box }[];
  readonly spawn: Point;
  readonly spawnHeading: number;
}

function doorOf(box: Box, side: Side): Point {
  return sidePoint(box, side, DOOR_GAP);
}

function landmark(
  id: LandmarkKind,
  side: Side,
  ...parts: [Box, ...Box[]]
): Landmark {
  return { id, parts, door: doorOf(parts[0], side) };
}

function buildLandmarks(): Landmark[] {
  return [
    // The long axis goes from west-southwest to east-northeast.
    // The main door is at the west-southwest end.
    landmark("church", "W", metres(0, 0, 36, 14, 22)),
    landmark("tower", "S", metres(41, -9, 6, 6, 22)),
    landmark("townhall", "S", metres(166, -184, 28, 16, -55)),
    landmark(
      "castle",
      "S",
      metres(-207, -173, 40, 22, 25),
      // The round tower is at the northeast corner.
      metres(-191, -162, 9, 9, 25),
    ),
    landmark("thermal", "E", metres(-145, -405, 90, 26, 72)),
  ];
}

interface StreetSpec {
  id: string;
  east: number;
  north: number;
  degrees: number;
  length: number;
}

// Streets follow the PNG map. It does not show the west street.
// The layout text puts it between the south street and the pedestrian bridge.
const STREET_SPECS: readonly StreetSpec[] = [
  { id: "north", east: 110, north: 12, degrees: 121.9, length: 163 },
  { id: "east", east: 140, north: -49, degrees: 20.9, length: 123 },
  { id: "south", east: 87, north: -83, degrees: -62.6, length: 541 },
  { id: "west", east: 134, north: -178, degrees: 187.7, length: 142 },
  { id: "main-road", east: 212, north: -606, degrees: 17, length: 130 },
];

// A street box starts at its first point. Its u axis is the street.
function streetBox(spec: StreetSpec): Box {
  const start = metres(spec.east, spec.north, 0, 0, spec.degrees);
  const half = (spec.length * SCALE) / 2;
  return {
    x: start.x + Math.cos(start.a) * half,
    z: start.z + Math.sin(start.a) * half,
    hu: half,
    hv: STREET_HALF,
    a: start.a,
  };
}

interface SiteSpec {
  id: string;
  type: SiteType;
  street: string;
  along: number;
  // 1 is the left of the street direction. -1 is the right.
  side: 1 | -1;
}

// A house stands on a real building. A plot is in a real gap.
const SITE_SPECS: readonly SiteSpec[] = [
  {
    id: "house-north-1",
    type: "house",
    street: "north",
    along: 12,
    side: 1,
  },
  { id: "plot-north-1", type: "plot", street: "north", along: 42, side: 1 },
  {
    id: "plot-north-2",
    type: "plot",
    street: "north",
    along: 108,
    side: 1,
  },
  {
    id: "house-east-1",
    type: "house",
    street: "east",
    along: 20,
    side: -1,
  },
  { id: "plot-east-1", type: "plot", street: "east", along: 88, side: 1 },
  {
    id: "house-south-1",
    type: "house",
    street: "south",
    along: 25,
    side: -1,
  },
  {
    id: "house-south-2",
    type: "house",
    street: "south",
    along: 93,
    side: 1,
  },
  {
    id: "plot-south-1",
    type: "plot",
    street: "south",
    along: 243,
    side: -1,
  },
  {
    id: "house-south-3",
    type: "house",
    street: "south",
    along: 310,
    side: 1,
  },
];

// A site faces its street. The door is on the side next to the street.
function buildSite(spec: SiteSpec, street: Street): Site {
  const size = { hu: 7 * SCALE, hv: 6 * SCALE };
  const offset = STREET_HALF + 1 + size.hv;
  const along = spec.along * SCALE;
  const cos = Math.cos(street.box.a);
  const sin = Math.sin(street.box.a);
  const start = {
    x: street.box.x - cos * street.box.hu,
    z: street.box.z - sin * street.box.hu,
  };
  // The v axis of the street box points to the right of its direction.
  const boundary: Box = {
    ...size,
    a: street.box.a,
    x: start.x + cos * along - sin * offset * -spec.side,
    z: start.z + sin * along + cos * offset * -spec.side,
  };
  const facing: Side = spec.side === 1 ? "S" : "N";
  return {
    id: spec.id,
    type: spec.type,
    street: spec.street,
    boundary,
    door: doorOf(boundary, facing),
  };
}

function treeRows(): Box[] {
  const trees: Box[] = [];
  // Rows west of the pools, north of the castle and behind the church.
  for (let i = 0; i < 18; i++) {
    trees.push(metres(-190 - (i % 3) * 9, -320 - i * 10, 2, 2, 0));
    trees.push(metres(-230 + i * 5, -130 + (i % 4) * 7, 2, 2, 0));
    trees.push(metres(-47 + i * 6, 25 + (i % 3) * 7, 2, 2, 0));
  }
  return trees;
}

function buildTrees(park: Box, blocked: readonly Box[]): Box[] {
  const trees = treeRows();
  for (let east = -325; east < -240; east += 16) {
    for (let north = -320; north < 170; north += 16) {
      // A fixed jitter keeps the trees the same in each visit.
      const shift = ((east * 7 + north * 13) % 9) - 4;
      const tree = metres(east + shift, north - shift, 2, 2, 0);
      const free = blocked.every((box) => !boxContains(box, tree, 15));
      if (free && boxContains(park, tree)) {
        trees.push(tree);
      }
    }
  }
  return trees;
}

// Use the axes of the square. The front of each house faces the square.
function aroundSquare(square: Box) {
  const place = (
    u: number,
    v: number,
    turn: number,
    hu: number,
    hv: number,
  ): Box => ({
    x: square.x + u * Math.cos(square.a) - v * Math.sin(square.a),
    z: square.z + u * Math.sin(square.a) + v * Math.cos(square.a),
    a: square.a + (turn * Math.PI) / 2,
    hu,
    hv,
  });
  const market = [
    ...[-5, 3, 11].map((v) => place(-20, v, -1, 3.5, 3)),
    ...[-10, -2, 6].map((v) => place(20, v, 1, 3.5, 3)),
    ...[-6, 2].map((u) => place(u, -22, 0, 3.5, 3)),
    ...[3, 11].map((u) => place(u, 22, 2, 3.5, 3)),
  ];
  const gardens = [
    place(-11, -3, 0, 2, 2),
    place(-4, -13, 0, 2, 2),
    place(-11, 10, 0, 2, 2),
    place(11, 11, 0, 2, 2),
    place(11, -5, 0, 2, 2),
  ];
  return { market, gardens };
}

function buildMap(): TownMap {
  const landmarks = buildLandmarks();
  const streets = STREET_SPECS.map((s) => ({ id: s.id, box: streetBox(s) }));
  const sites = SITE_SPECS.map((spec) =>
    buildSite(spec, streets.find((s) => s.id === spec.street) as Street),
  );
  const crossings: Crossing[] = [
    { id: "pedestrian", deck: metres(-44, -225, 92, 6, 37.5) },
    { id: "road", deck: metres(89, -644, 258, 10, 16.9) },
  ];
  const castle = landmarks.find((l) => l.id === "castle") as Landmark;
  const approachSide = sideNormal(castle.parts[0] as Box, "S");
  const castleApproach: Box = {
    x: castle.door.x + approachSide.x * (2 - DOOR_GAP),
    z: castle.door.z + approachSide.z * (2 - DOOR_GAP),
    hu: 2,
    hv: 1.2,
    a: (castle.parts[0] as Box).a + Math.PI / 2,
  };
  const square = metres(90, -40, 60, 70, 25.5);
  // Include the castle grounds. Keep the northeast corner west of the river.
  const park = metres(-250, -185, 160, 270, 0);
  const beach = metres(-49, -332, 60, 10, -61);
  const pools = [
    metres(-84, -405, 24, 14, 0),
    metres(-84, -430, 12, 8, 0),
    metres(-66, -415, 10, 10, 0),
  ];
  const protectedAreas = [
    { id: "square", box: square },
    { id: "church-grounds", box: metres(0, 0, 60, 44, 22) },
    { id: "beach", box: beach },
    { id: "park", box: park },
    { id: "thermal-park", box: metres(-98, -414, 90, 70, 0) },
    ...landmarks.flatMap((l) => l.parts.map((box) => ({ id: l.id, box }))),
    { id: "castle-approach", box: castleApproach },
    ...crossings.map(({ id, deck }) => ({
      id,
      box: { ...deck, hu: deck.hu + BRIDGE_ENTRANCE * SCALE },
    })),
    ...streets.map((s) => ({ id: s.id, box: s.box })),
  ];
  const church = world(0, 0);
  return {
    bounds: { minX: -170, maxX: 185, minZ: -90, maxZ: 350 },
    river: buildRiver(SCALE),
    crossings,
    landmarks,
    streets,
    sites,
    square,
    ...aroundSquare(square),
    beach,
    park,
    pools,
    castleApproach,
    trees: buildTrees(park, [
      ...landmarks.flatMap((l) => l.parts),
      castleApproach,
    ]),
    protectedAreas,
    spawn: { x: square.x, z: square.z },
    spawnHeading: Math.atan2(church.x - square.x, church.z - square.z),
  };
}

export const TOWN: TownMap = buildMap();

// Boxes that the character cannot enter. Each house is solid. Each plot is empty.
export function solidBoxes(map: TownMap): Box[] {
  return [
    ...map.landmarks.flatMap((l) => l.parts),
    ...map.pools,
    ...map.market,
    ...map.gardens,
    ...map.trees,
    ...map.sites.filter((s) => s.type === "house").map((s) => s.boundary),
  ];
}

// The same town with a house on each plot. An access route must work here too.
export function withAllSitesBuilt(map: TownMap): TownMap {
  return { ...map, sites: map.sites.map((s) => ({ ...s, type: "house" })) };
}

export function onBridge(map: TownMap, p: Point): boolean {
  return map.crossings.some((c) => boxContains(c.deck, p));
}

// Positive values mean the northeast bank. Negative values mean the southwest bank.
export function bankSide(map: TownMap, p: Point): number {
  const { west, east } = banksAt(map.river, p.z);
  return Math.sign(p.x - (west + east) / 2);
}

export function inRiver(map: TownMap, p: Point): boolean {
  const { west, east } = banksAt(map.river, p.z);
  return p.x >= west && p.x <= east;
}
