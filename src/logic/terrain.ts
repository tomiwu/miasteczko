import { boxContains, type Box, type Point } from "./geometry";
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
}

interface Solid {
  readonly box: Box;
  // A circle around the box. It makes the check fast.
  readonly reach: number;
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
    reach: Math.hypot(box.hu, box.hv),
  }));
  const { bounds } = map;
  const inBounds = (p: Point): boolean =>
    p.x >= bounds.minX &&
    p.x <= bounds.maxX &&
    p.z >= bounds.minZ &&
    p.z <= bounds.maxZ;
  const inSolid = (p: Point): boolean =>
    solids.some(
      (s) =>
        Math.abs(p.x - s.box.x) <= s.reach &&
        Math.abs(p.z - s.box.z) <= s.reach &&
        boxContains(s.box, p),
    );
  const walkable = (p: Point): boolean =>
    inBounds(p) && !inSolid(p) && (!inRiver(map, p) || onBridge(map, p));
  return {
    map,
    walkable,
    canStand: (p) =>
      PROBES.every((d) => walkable({ x: p.x + d.x, z: p.z + d.z })),
  };
}
