import { PARCEL_PRICES } from "../config";
import {
  boxesOverlap,
  distance,
  sidePoint,
  strip,
  toLocal,
  type Box,
  type Point,
  type Side,
} from "./geometry";
import { banksAt, type BankRow } from "./river";
import type { Site } from "./townMap";

// The local player owns a parcel under this ID. A server can send other IDs later.
export const LOCAL_PLAYER = "me";

export type ParcelKind = "house" | "plot";

// Plain data. It has no functions, so a server can send it as JSON.
export interface Parcel {
  // Stable. The save keeps it. Do not change an ID after a release.
  readonly id: string;
  readonly kind: ParcelKind;
  readonly box: Box;
  // A point on walkable ground just outside the box.
  readonly access: Point;
  // The price in coins.
  readonly price: number;
  // A player ID, or null for a free parcel.
  readonly owner: string | null;
}

export interface ParcelInput {
  readonly sites: readonly Site[];
  // Sites that a shop uses. They are not for sale.
  readonly shopSites: readonly string[];
  // Streets and paths. Each new parcel is near one of them.
  readonly roads: readonly Box[];
  // Everything else that a parcel must stay off.
  readonly blocked: readonly Box[];
  readonly river: readonly BankRow[];
  readonly bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
}

// Half sizes of a new parcel, in world units.
const HALF_U = 3;
const HALF_V = 2.6;
// Free ground between a parcel and any other area.
const GAP = 0.8;
// The access point is this far outside the box.
const ACCESS_GAP = 0.9;
// A parcel is not farther than this from a street or a path.
const MAX_ROAD_DISTANCE = 26;
// A parcel stays this far from the river. The river bank keeps its trees.
const RIVER_GAP = 6;
// Half width of the free lane between an access point and the road.
const LANE_HALF = 0.6;
const STEP = HALF_U * 2 + GAP;

function toParcel(id: string, kind: ParcelKind, box: Box, access: Point) {
  return { id, kind, box, access, price: PARCEL_PRICES[kind], owner: null };
}

// True if the box, with a margin, reaches the water.
function nearWater(river: readonly BankRow[], box: Box): boolean {
  const steps = [-1, -0.5, 0, 0.5, 1];
  return steps.some((s) =>
    steps.some((t) => {
      const u = s * (box.hu + RIVER_GAP);
      const v = t * (box.hv + RIVER_GAP);
      const x = box.x + Math.cos(box.a) * u - Math.sin(box.a) * v;
      const z = box.z + Math.sin(box.a) * u + Math.cos(box.a) * v;
      const { west, east } = banksAt(river, z);
      return x >= west && x <= east;
    }),
  );
}

// The lane is a free strip from an access point toward the road.
// It ends one unit short of the road. No parcel may cover it.
function laneFrom(access: Point, road: Box): Box {
  const end = roadPoint(road, access);
  const length = distance(access, end);
  const to = length > 1 ? lerp(access, end, (length - 1) / length) : access;
  const lane = strip(access, to, LANE_HALF);
  return { ...lane, hu: lane.hu + LANE_HALF };
}

function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

// The closest point of a road box to a point.
function roadPoint(road: Box, p: Point): Point {
  const { u, v } = toLocal(road, p);
  const cu = Math.max(-road.hu, Math.min(road.hu, u));
  const cv = Math.max(-road.hv, Math.min(road.hv, v));
  return {
    x: road.x + Math.cos(road.a) * cu - Math.sin(road.a) * cv,
    z: road.z + Math.sin(road.a) * cu + Math.cos(road.a) * cv,
  };
}

function nearestRoad(roads: readonly Box[], p: Point): Box | undefined {
  const far = (road: Box): number => {
    const q = roadPoint(road, p);
    return Math.hypot(q.x - p.x, q.z - p.z);
  };
  const best = roads.reduce((a, b) => (far(b) < far(a) ? b : a));
  return far(best) <= MAX_ROAD_DISTANCE ? best : undefined;
}

// Free houses and plots that the map already reserves. Shops keep their houses.
function reservedParcels(input: ParcelInput): Parcel[] {
  return input.sites
    .filter((site) => !input.shopSites.includes(site.id))
    .map((site) =>
      toParcel(`parcel-${site.id}`, site.type, site.boundary, site.door),
    );
}

interface Entry {
  readonly access: Point;
  readonly lane: Box;
}

const SIDES: readonly Side[] = ["N", "S", "E", "W"];

// Tries the sides in turn. The first side with free ground and a free lane wins.
// A side that is closer to the road comes first.
function findEntry(
  input: ParcelInput,
  taken: readonly Box[],
  box: Box,
  road: Box,
): Entry | undefined {
  const toRoad = (q: Point): number => distance(q, roadPoint(road, q));
  return SIDES.map((side) => sidePoint(box, side, ACCESS_GAP))
    .sort((p, q) => toRoad(p) - toRoad(q))
    .map((access) => ({ access, lane: laneFrom(access, road) }))
    .find(
      ({ lane }) =>
        taken.every((other) => !boxesOverlap(lane, other)) &&
        !nearWater(input.river, lane),
    );
}

// True if a box sits on free, dry ground.
function fits(input: ParcelInput, taken: readonly Box[], box: Box): boolean {
  return (
    taken.every((other) => !boxesOverlap(box, other, GAP)) &&
    !nearWater(input.river, box)
  );
}

// One try at a parcel with this centre. It turns to the nearest road.
// It needs free ground, dry land and a free lane.
function tryParcel(
  input: ParcelInput,
  taken: readonly Box[],
  centre: Point,
  id: string,
): { parcel: Parcel; lane: Box } | undefined {
  const road = nearestRoad(input.roads, centre);
  if (!road) {
    return undefined;
  }
  const box: Box = { ...centre, hu: HALF_U, hv: HALF_V, a: road.a };
  const entry = fits(input, taken, box) && findEntry(input, taken, box, road);
  return entry
    ? { parcel: toParcel(id, "plot", box, entry.access), lane: entry.lane }
    : undefined;
}

// Fills free grass with parcels in a fixed order. The same map gives the same IDs.
// Each parcel has a free lane from its access point to the nearest road.
// A house on every parcel still leaves a route to each access point.
function grassParcels(input: ParcelInput, taken: Box[]): Parcel[] {
  const { bounds } = input;
  const parcels: Parcel[] = [];
  const cols = Math.floor((bounds.maxX - bounds.minX) / STEP);
  const rows = Math.floor((bounds.maxZ - bounds.minZ) / STEP);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const centre = {
        x: bounds.minX + (col + 0.5) * STEP,
        z: bounds.minZ + (row + 0.5) * STEP,
      };
      const found = tryParcel(
        input,
        taken,
        centre,
        `parcel-grass-${col}-${row}`,
      );
      if (found) {
        taken.push(found.parcel.box, found.lane);
        parcels.push(found.parcel);
      }
    }
  }
  return parcels;
}

// Divides the free land into parcels. Every parcel is free at first.
export function buildParcels(input: ParcelInput): Parcel[] {
  const reserved = reservedParcels(input);
  const taken = [
    ...input.blocked,
    ...input.sites.map((s) => s.boundary),
    ...reserved.map((p) => ({ ...p.access, hu: 0.6, hv: 0.6, a: 0 })),
  ];
  return [...reserved, ...grassParcels(input, taken)];
}

// Returns the parcels with the listed IDs owned by a player.
export function withOwner(
  parcels: readonly Parcel[],
  ids: readonly string[],
  owner: string | null = LOCAL_PLAYER,
): Parcel[] {
  return parcels.map((p) => (ids.includes(p.id) ? { ...p, owner } : p));
}

export function ownedBy(parcels: readonly Parcel[], owner: string): string[] {
  return parcels.filter((p) => p.owner === owner).map((p) => p.id);
}
