import {
  boxContains,
  boxesOverlap,
  distance,
  type Box,
  type Point,
} from "./geometry";
import {
  CHARACTER_RADIUS,
  inRiver,
  onBridge,
  solidBoxes,
  type TownMap,
} from "./townMap";

export interface Terrain {
  readonly map: TownMap;
  // True if a point is ground, not a wall, not water.
  walkable(p: Point): boolean;
  // True if the whole character circle fits on walkable ground.
  canStand(p: Point): boolean;
  // Check the full segment. Point samples can miss a corner between steps.
  clearOfSolids(from: Point, to: Point): boolean;
}

interface Solid {
  readonly box: Box;
  readonly padded: Box;
  // A circle around the box. It makes the check fast.
  readonly reach: number;
}

// A short grid step only needs the solids near its row.
function indexSolids(solids: Solid[]) {
  const rows = new Map<number, Solid[]>();
  const row = (z: number): number => Math.floor(z / 8);
  const margin = 1;
  for (const solid of solids) {
    const { box, reach } = solid;
    const first = row(box.z - reach - margin);
    const last = row(box.z + reach + margin);
    for (let i = first; i <= last; i++) {
      const list = rows.get(i) ?? [];
      list.push(solid);
      rows.set(i, list);
    }
  }
  return (z: number, halfLength = 0): Solid[] =>
    halfLength > margin ? solids : (rows.get(row(z)) ?? []);
}

const PROBES: readonly Point[] = [
  { x: 0, z: 0 },
  { x: CHARACTER_RADIUS, z: 0 },
  { x: -CHARACTER_RADIUS, z: 0 },
  { x: 0, z: CHARACTER_RADIUS },
  { x: 0, z: -CHARACTER_RADIUS },
];

export function createTerrain(map: TownMap): Terrain {
  const solids: Solid[] = solidBoxes(map).map((box) => ({
    box,
    padded: {
      ...box,
      hu: box.hu + CHARACTER_RADIUS,
      hv: box.hv + CHARACTER_RADIUS,
    },
    reach: Math.hypot(box.hu, box.hv) + Math.SQRT2 * CHARACTER_RADIUS,
  }));
  const nearby = indexSolids(solids);
  const { bounds } = map;
  const inBounds = (p: Point): boolean =>
    p.x >= bounds.minX &&
    p.x <= bounds.maxX &&
    p.z >= bounds.minZ &&
    p.z <= bounds.maxZ;
  const inSolid = (p: Point, shape: "box" | "padded"): boolean =>
    nearby(p.z).some(
      (s) =>
        Math.abs(p.x - s.box.x) <= s.reach &&
        Math.abs(p.z - s.box.z) <= s.reach &&
        boxContains(s[shape], p),
    );
  const ground = (p: Point): boolean =>
    inBounds(p) && (!inRiver(map, p) || onBridge(map, p));
  return {
    map,
    walkable: (p) => ground(p) && !inSolid(p, "box"),
    canStand: (p) =>
      !inSolid(p, "padded") &&
      PROBES.every((d) => ground({ x: p.x + d.x, z: p.z + d.z })),
    clearOfSolids(from, to) {
      const line: Box = {
        x: (from.x + to.x) / 2,
        z: (from.z + to.z) / 2,
        hu: distance(from, to) / 2,
        hv: 0,
        a: Math.atan2(to.z - from.z, to.x - from.x),
      };
      return !nearby(line.z, line.hu).some(
        (s) =>
          Math.abs(line.x - s.box.x) <= s.reach + line.hu &&
          Math.abs(line.z - s.box.z) <= s.reach + line.hu &&
          boxesOverlap(s.padded, line, 1e-8),
      );
    },
  };
}
