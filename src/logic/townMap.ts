import {
  boxContains,
  boxesOverlap,
  sidePoint,
  sideNormal,
  strip,
  type Box,
  type Point,
  type Side,
} from "./geometry";
import { housingBoxes } from "./housing";
import { avenues, buildParcels, type Parcel } from "./parcels";
import { banksAt, buildRiver, type BankRow } from "./river";
import { SHOP_SITES } from "./shops";

// One scale for the whole town. One world unit is 1 / SCALE metres.
export const SCALE = 0.26;
// The character is a circle. Its radius keeps it off walls and the river.
export const CHARACTER_RADIUS = 0.45;
export const DOOR_GAP = 0.8;
const STREET_HALF = 1.6;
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
  // Free land for sale. The map lists every parcel as free. A save sets the owner.
  readonly parcels: readonly Parcel[];
  readonly square: Box;
  readonly market: readonly Box[];
  readonly gardens: readonly Box[];
  readonly furniture: readonly {
    kind: "lamp" | "bench" | "fountain" | "parasol";
    box: Box;
  }[];
  readonly paths: readonly Box[];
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
    landmark("church", "W", metres(0, 0, 62, 26, 28)),
    landmark("tower", "S", metres(41, -9, 12, 12, 28)),
    landmark("townhall", "S", metres(166, -184, 34, 20, -55)),
    landmark(
      "castle",
      "S",
      metres(-207, -173, 46, 34, 10),
      // The round tower is at the northeast corner.
      metres(-191, -162, 24, 24, 10),
      metres(-244, -166.5, 28, 44, 10),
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
  const offset = 13 * SCALE;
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

// Places for trees between the pairs of parcel rows.
function avenuePoints(bounds: TownMap["bounds"]): Point[] {
  const count = Math.floor((bounds.maxX - bounds.minX - 3) / 2);
  return avenues(bounds).flatMap((z) =>
    Array.from({ length: count }, (_, i) => ({
      x: bounds.minX + 2 + i * 2,
      z,
    })),
  );
}

// Trees stand closer to a parcel than to a building. The character can still
// walk between the trunk and the parcel.
function buildTrees(map: TownMap, blocked: Box[], lots: Box[]): Box[] {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  const trees: Box[] = [];
  const dry = (x: number, z: number) => {
    const { west, east } = banksAt(map.river, z);
    return x >= minX && x <= maxX && (x <= west - 2 || x >= east + 2);
  };
  const plant = (x: number, z: number) => {
    if (!dry(x, z)) return;
    const tree = { x, z, hu: 0.38, hv: 0.38, a: 0 };
    if (blocked.some((b) => boxContains(b, tree, 3.4))) return;
    if (lots.some((b) => boxContains(b, tree, 2.28))) return;
    if (!trees.some((t) => boxContains(t, tree, 3.8))) trees.push(tree);
  };
  for (let z = minZ; z < maxZ; z += 4.6) {
    const { west, east } = banksAt(map.river, z);
    plant(west - 3.5, z);
    plant(east + 3.5, z);
  }
  avenuePoints(map.bounds).forEach(({ x, z }) => plant(x, z));
  // Use fixed offsets to give each grove an irregular edge.
  for (let z = minZ + 2; z < maxZ - 1; z += 7) {
    for (let x = minX + 2; x < maxX - 1; x += 7) {
      plant(x + 1.9 * Math.sin(x * 7 + z), z + 1.9 * Math.cos(x + z * 13));
    }
  }
  return trees;
}

function streetHouses(road: Box, blocked: Box[], houses: Box[]) {
  for (let u = 2.6 - road.hu; u < road.hu - 2; u += 5.3) {
    for (const side of [-1, 1]) {
      const a = road.a;
      const x = road.x + u * Math.cos(a) + side * 4.5 * Math.sin(a);
      const z = road.z + u * Math.sin(a) - side * 4.5 * Math.cos(a);
      const b = { x, z, hu: 2.42, hv: 2.1, a: side === 1 ? a : a + Math.PI };
      const free = (other: Box) => !boxesOverlap(b, other, 0.36);
      if ([...blocked, ...houses].every(free)) houses.push(b);
    }
  }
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
    ...[-1, 4.3].map((v) => place(-11.65, v, -1, 2.42, 2.1)),
    ...[-6, -0.7, 3.9].map((v) => place(11, v, 1, 2.1, 2.1)),
    ...[-3.5, 1.6].map((u) => place(u, -12, 0, 2.32, 2.1)),
    ...[0, 5.3].map((u) => place(u, 12, 2, 2.42, 2.1)),
  ];
  const gardens = [-5.5, 5.5].flatMap((u) =>
    [-2.4, 5].map((v) => place(u, v, 0, 1.24, 1.24)),
  );
  const furniture: TownMap["furniture"] = [
    { kind: "fountain", box: place(1, -4, 0, 1.85, 1.85) },
    ...[-1, 0, 1].map((i) => ({
      kind: "parasol" as const,
      box: metres(-60 + i * 16, -332 - i * 27, 2, 2, 0),
    })),
    ...[-1, 1].flatMap((s) => [
      { kind: "bench" as const, box: place(6 * s, 1, s, 1.3, 0.43) },
      { kind: "lamp" as const, box: place(3.5 * s, -7, 0, 0.23, 0.23) },
      { kind: "lamp" as const, box: place(3 * s, 6, 0, 0.23, 0.23) },
    ]),
  ];
  return { market, gardens, furniture };
}

function buildMap(): TownMap {
  const landmarks = buildLandmarks();
  const streets = STREET_SPECS.map((s) => ({ id: s.id, box: streetBox(s) }));
  const sites = SITE_SPECS.map((spec) =>
    buildSite(spec, streets.find((s) => s.id === spec.street) as Street),
  );
  const crossings: Crossing[] = [
    { id: "pedestrian", deck: metres(-44, -225, 92, 10, 37.5) },
    { id: "road", deck: metres(89, -644, 258, 17, 16.9) },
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
  const park = metres(-247, -201, 166, 238, 0);
  const beach = metres(-49, -332, 112, 48, -61);
  const pools = [
    metres(-82, -406, 56, 34, 0),
    metres(-68, -454, 44, 40, 0),
    metres(-36, -412, 28, 28, 0),
  ];
  const protectedAreas = [
    { id: "square", box: square },
    { id: "church-grounds", box: metres(0, 0, 60, 44, 22) },
    { id: "beach", box: beach },
    { id: "park", box: park },
    { id: "thermal-park", box: metres(-98, -414, 160, 132, 0) },
    ...landmarks.flatMap((l) => l.parts.map((box) => ({ id: l.id, box }))),
    { id: "castle-approach", box: castleApproach },
    ...crossings.map(({ id, deck }) => ({
      id,
      box: { ...deck, hu: deck.hu + BRIDGE_ENTRANCE * SCALE },
    })),
    ...streets.map((s) => ({ id: s.id, box: s.box })),
  ];
  const church = world(0, 0);
  const west = sidePoint(crossings[0]!.deck, "W", -1);
  const south = world(-145, -495);
  const paths = [
    strip(west, castleApproach, 1.6),
    strip(west, landmarks.find((l) => l.id === "thermal")!.door, 1.6),
    strip(square, landmarks.find((l) => l.id === "tower")!.door, 1.4),
    strip(world(83, -85), sidePoint(crossings[0]!.deck, "E", -1), 1.6),
    strip(world(-32, -40), world(70, -175), 1.4),
    strip(south, sidePoint(crossings[1]!.deck, "W", 0), 1.8),
    strip(south, world(-9, -495), 1.8),
  ];
  const map: TownMap = {
    bounds: { minX: -89, maxX: 97, minZ: -46, maxZ: 182 },
    river: buildRiver(SCALE),
    crossings,
    landmarks,
    streets,
    sites,
    parcels: [],
    square,
    ...aroundSquare(square),
    beach,
    park,
    pools,
    castleApproach,
    trees: [],
    paths,
    protectedAreas,
    spawn: { x: square.x, z: square.z },
    spawnHeading: Math.atan2(church.x - square.x, church.z - square.z),
  };
  const blocked = [
    ...protectedAreas
      .filter((area) => area.id !== "park")
      .map((area) => area.box),
    ...sites.map((s) => s.boundary),
    ...paths,
    ...landmarks.map(({ parts, door }) => {
      const line = strip(parts[0]!, door, 1);
      return { ...line, hu: line.hu + 10 };
    }),
  ];
  const market = [...map.market];
  for (const street of streets) streetHouses(street.box, blocked, market);
  const parcels = buildParcels({
    sites,
    shopSites: Object.values(SHOP_SITES),
    roads: [...streets.map((s) => s.box), ...paths],
    blocked: [
      ...blocked,
      map.park,
      ...market,
      ...map.gardens,
      ...map.furniture.map((item) => item.box),
      ...pools,
    ],
    housing: housingBoxes(SCALE),
    river: map.river,
    bounds: map.bounds,
  });
  // Trees keep off each parcel and its access point.
  const lots = parcels.flatMap((p) => [
    p.box,
    { ...p.access, hu: 0.2, hv: 0.2, a: 0 },
  ]);
  const trees = buildTrees(map, [...blocked, ...market], lots);
  return { ...map, market, parcels, trees };
}

export const TOWN: TownMap = buildMap();

// Boxes that the character cannot enter. Each house is solid. Each plot is empty.
export function solidBoxes(map: TownMap): Box[] {
  return [
    ...map.landmarks.flatMap((l) => l.parts),
    ...map.pools,
    ...map.market,
    ...map.gardens,
    ...map.furniture.map((item) => item.box),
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
