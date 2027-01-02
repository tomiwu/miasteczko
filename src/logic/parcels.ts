import { PARCEL_PRICES } from "../config";
import {
  boxContains,
  boxesOverlap,
  distance,
  sidePoint,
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
  // Streets and paths. Each new parcel has its access point on the side of one.
  readonly roads: readonly Box[];
  // Everything else that a parcel must stay off.
  readonly blocked: readonly Box[];
  // The zoning plan. A parcel centre must be inside one of these boxes.
  readonly housing: readonly Box[];
  readonly river: readonly BankRow[];
  readonly bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
}

// Half sizes of a new parcel, in world units.
const HALF_U = 4.2;
const HALF_V = 3.5;
// Free ground on every side of a new parcel. The character can walk there,
// so a house on every parcel still leaves a route to each access point.
// It is the width of the character plus one cell of the route grid.
const GAP = 2;
// The access point is in the middle of the gap.
const ACCESS_GAP = GAP / 2;
// A parcel stays this far from the river. The river bank keeps its trees.
const RIVER_GAP = 6;
// The rows are in pairs. An avenue with trees is between two pairs.
const AVENUE = 4.6;
const ROW = HALF_V * 2 + GAP;
const PAIR = ROW * 2 - GAP + AVENUE;
// The search for free ground moves in steps of this size.
const STEP = 1;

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

function roadDistance(roads: readonly Box[], p: Point): number {
  return Math.min(...roads.map((road) => distance(p, roadPoint(road, p))));
}

// Free houses and plots that the map already reserves. Shops keep their houses.
function reservedParcels(input: ParcelInput): Parcel[] {
  return input.sites
    .filter((site) => !input.shopSites.includes(site.id))
    .map((site) =>
      toParcel(`parcel-${site.id}`, site.type, site.boundary, site.door),
    );
}

const SIDES: readonly Side[] = ["N", "S", "E", "W"];

// The access point is on the side that is closest to a street or a path.
function accessOf(roads: readonly Box[], box: Box): Point {
  return SIDES.map((side) => sidePoint(box, side, ACCESS_GAP))
    .map((p) => ({ p, far: roadDistance(roads, p) }))
    .reduce((a, b) => (b.far < a.far ? b : a)).p;
}

// True if a box sits on free, dry ground.
function fits(input: ParcelInput, taken: readonly Box[], box: Box): boolean {
  return (
    taken.every((other) => !boxesOverlap(box, other, GAP)) &&
    !nearWater(input.river, box)
  );
}

// The start of each pair of rows, from north to south.
function pairStarts({ minZ, maxZ }: ParcelInput["bounds"]): number[] {
  const count = Math.floor((maxZ - minZ - GAP * 2 + AVENUE) / PAIR);
  return Array.from({ length: count }, (_, i) => minZ + GAP + i * PAIR);
}

// The middle line of each avenue. The town plants trees there.
export function avenues(bounds: ParcelInput["bounds"]): number[] {
  return pairStarts(bounds).map((z) => z + PAIR - AVENUE / 2);
}

// Fills one row from west to east. Each parcel takes the first free ground.
// The ID holds the row and the step, so one ID is always the same place.
function fillRow(input: ParcelInput, taken: Box[], row: number, z: number) {
  const { minX, maxX } = input.bounds;
  const first = minX + GAP + HALF_U;
  const count = Math.floor((maxX - GAP - HALF_U - first) / STEP) + 1;
  // Only the boxes near the row matter. This keeps the start of the game fast.
  const near = taken.filter(
    (b) => Math.abs(b.z - z) < Math.hypot(b.hu, b.hv) + HALF_V + GAP,
  );
  return Array.from({ length: count }, (_, step) => step).flatMap((step) => {
    const box: Box = {
      x: first + step * STEP,
      z,
      hu: HALF_U,
      hv: HALF_V,
      a: 0,
    };
    if (!fits(input, near, box)) {
      return [];
    }
    near.push(box);
    taken.push(box);
    const access = accessOf(input.roads, box);
    return [toParcel(`parcel-grass-${row}-${step}`, "plot", box, access)];
  });
}

// The main rows come first. Then closer rows fill the pockets that remain.
function rowCentres(bounds: ParcelInput["bounds"]): number[] {
  const first = bounds.minZ + GAP + HALF_V;
  const count = Math.floor((bounds.maxZ - GAP - HALF_V - first) / STEP) + 1;
  return [
    ...pairStarts(bounds).flatMap((z) => [z + HALF_V, z + HALF_V + ROW]),
    ...Array.from({ length: count }, (_, i) => first + i * STEP),
  ];
}

// Fills all free grass in a fixed order. The same map gives the same IDs.
function grassParcels(input: ParcelInput, taken: Box[]): Parcel[] {
  return rowCentres(input.bounds).flatMap((z, row) =>
    fillRow(input, taken, row, z),
  );
}

// Divides the free land into parcels. Every parcel is free at first.
// The search runs over all free grass, so a parcel that stays keeps its ID
// and its place. Only the parcels in a housing area are kept.
export function buildParcels(input: ParcelInput): Parcel[] {
  const reserved = reservedParcels(input);
  const taken = [
    ...input.blocked,
    ...input.sites.map((s) => s.boundary),
    ...reserved.map((p) => ({ ...p.access, hu: 0.6, hv: 0.6, a: 0 })),
  ];
  return [...reserved, ...grassParcels(input, taken)].filter((p) =>
    input.housing.some((area) => boxContains(area, p.box)),
  );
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
