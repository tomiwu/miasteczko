import { boxContains, toLocal, type Box, type Point } from "./geometry";
import { metres, origin, spacing } from "./heightGrid";
import { banksAt } from "./river";
import { onBridge, SCALE, type TownMap } from "./townMap";

export const WATER_LEVEL = 0;
export const DECK_HEIGHT = 1;
export const PLANK_HEIGHT = 0.2;
const BED = WATER_LEVEL - 0.4;
const LAST = metres.length - 1;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number) => Math.max(0, Math.min(LAST, n));
const fraction = (n: number) => Math.max(0, Math.min(1, n));

// Bilinear interpolation of the source data. Do not apply a second height correction.
function interpolate(
  grid: readonly (readonly number[])[],
  { x, z }: Point,
): number {
  const column = clamp((x - origin.x) / spacing.x);
  const row = clamp((z - origin.z) / spacing.z);
  const i = Math.min(LAST - 1, Math.floor(column));
  const j = Math.min(LAST - 1, Math.floor(row));
  const across = (r: readonly number[]) => mix(r[i]!, r[i + 1]!, column - i);
  return mix(across(grid[j]!), across(grid[j + 1]!), row - j);
}

export function sampleHeight(p: Point): number {
  return SCALE * interpolate(metres, p);
}

function gap(box: Box, p: Point): number {
  const { u, v } = toLocal(box, p);
  return Math.hypot(
    Math.max(0, Math.abs(u) - box.hu),
    Math.max(0, Math.abs(v) - box.hv),
  );
}

// Limit the grade in both directions. Extend the limit past the sides of each road.
function limitGrade(line: number[], step: number) {
  for (let i = 1; i < line.length; i++) {
    line[i] = Math.min(line[i]!, line[i - 1]! + step);
  }
}

interface Vertex extends Point {
  y: number;
}

function roadHeights(map: TownMap) {
  const roads = [...map.paths, ...map.streets.map((s) => s.box)];
  const grid = metres.map((row) => row.map((y) => y * SCALE));
  const limit = (line: number[], step: number) => {
    limitGrade(line, step * 0.06);
    limitGrade(line.reverse(), step * 0.06);
    line.reverse();
  };
  grid.forEach((row) => limit(row, spacing.x));
  grid[0]!.forEach((_, i) => {
    const column = grid.map((row) => row[i]!);
    limit(column, spacing.z);
    grid.forEach((row, j) => (row[i] = column[j]!));
  });
  return (p: Point) => {
    const distance = Math.min(...roads.map((road) => gap(road, p)));
    return mix(
      interpolate(grid, p),
      sampleHeight(p),
      fraction((distance - 5) / 4),
    );
  };
}

// A wide earth ramp also lets the player enter a bridge from the side.
// Keep the land just below the deck. The ramps fall by 0.14 per world unit.
function ramp(deck: Box, top: number, p: Point) {
  return top - 0.005 - Math.max(0, gap(deck, p) - 2.8) * 0.14;
}

function plankTop(map: TownMap) {
  return sampleHeight(map.castleApproach) + PLANK_HEIGHT;
}

function bankHeight(map: TownMap, p: Point, distance: number, height: number) {
  const beach = gap(map.beach, p);
  const shore = Math.min(0.32, distance * 0.043);
  const bank = mix(shore, Math.max(0.16, height), Math.min(1, beach / 4));
  const land = mix(
    Math.min(bank, distance * 0.09),
    height,
    fraction((distance - 5) / 5),
  );
  const ramps = map.crossings.map(({ deck }) => ramp(deck, DECK_HEIGHT, p));
  return Math.max(land, ramp(map.castleApproach, plankTop(map), p), ...ramps);
}

// Keep a vertex at each turn of each bank. The water and collision lines then agree.
function rowsOf(map: TownMap) {
  const height = roadHeights(map);
  const xs = [-500, ...metres.map((_, i) => origin.x + i * spacing.x), 500];
  const zs = new Set(metres.map((_, i) => origin.z + i * spacing.z));
  for (const row of map.river) zs.add(row.z);
  return [...zs]
    .sort((a, b) => a - b)
    .map((z) => {
      const { west, east } = banksAt(map.river, z);
      const land = (x: number): Vertex => {
        const p = { x, z };
        return {
          ...p,
          y: bankHeight(map, p, Math.max(west - x, x - east), height(p)),
        };
      };
      return {
        z,
        left: [...xs.filter((x) => x < west - 0.5), west].map(land),
        right: [east, ...xs.filter((x) => x > east + 0.5)].map(land),
      };
    });
}

// Join two rows from west to east. Keep the edges for height checks during play.
function join(
  a: Vertex[],
  b: Vertex[],
  add: (a: Vertex, b: Vertex, c: Vertex) => void,
) {
  let i = 0;
  let j = 0;
  const edges = [{ north: a[0]!, south: b[0]! }];
  const triangles = a.length + b.length - 2;
  while (i + j < triangles) {
    const nextA = a[i + 1]?.x ?? Infinity;
    const nextB = b[j + 1]?.x ?? Infinity;
    const north = a[i]!;
    const south = b[j]!;
    const next = nextA <= nextB ? a[++i]! : b[++j]!;
    add(north, south, next);
    edges.push({ north: a[i]!, south: b[j]! });
  }
  return edges;
}

// Return the height on the same triangle that the renderer draws.
function between(edges: ReturnType<typeof join>, x: number, t: number) {
  const at = (i: number, key: "x" | "y") => {
    const { north, south } = edges[i]!;
    return mix(north[key], south[key], t);
  };
  let lo = 0;
  let hi = edges.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (at(mid, "x") < x) lo = mid;
    else hi = mid;
  }
  const left = at(lo, "x");
  const width = at(hi, "x") - left;
  return mix(
    at(lo, "y"),
    at(hi, "y"),
    fraction((x - left) / Math.max(width, 1e-9)),
  );
}

export function createRelief(map: TownMap) {
  const rows = rowsOf(map);
  const positions: number[] = [];
  const indices: number[] = [];
  const ids = new Map<Vertex, number>();
  function index(p: Vertex) {
    if (!ids.has(p)) {
      ids.set(p, positions.length / 3);
      positions.push(p.x, p.y, p.z);
    }
    return ids.get(p)!;
  }
  const triangle = (a: Vertex, b: Vertex, c: Vertex) => {
    indices.push(index(a), index(b), index(c));
  };
  const channel = rows.map(({ z, left, right }) => {
    const west = left.at(-1)!;
    const east = right[0]!;
    return [
      { ...west },
      { x: west.x, z, y: BED },
      { x: east.x, z, y: BED },
      { ...east },
    ];
  });
  const strips = rows.slice(1).map((row, i) => {
    const left = join(rows[i]!.left, row.left, triangle);
    const right = join(rows[i]!.right, row.right, triangle);
    for (let j = 0; j < 3; j++) {
      const a = channel[i]!;
      const b = channel[i + 1]!;
      triangle(a[j]!, b[j]!, a[j + 1]!);
      triangle(a[j + 1]!, b[j]!, b[j + 1]!);
    }
    return { left, right };
  });
  function ground(p: Point) {
    const { west, east } = banksAt(map.river, p.z);
    if (p.x > west && p.x < east) return BED;
    const side = p.x <= west ? "left" : "right";
    const j = rows.findIndex((row) => row.z >= p.z);
    if (j < 1) return sampleHeight(p);
    const a = rows[j - 1]!;
    const b = rows[j]!;
    return between(strips[j - 1]![side], p.x, (p.z - a.z) / (b.z - a.z));
  }
  function walk(p: Point) {
    if (onBridge(map, p)) return DECK_HEIGHT;
    if (boxContains(map.castleApproach, p)) return plankTop(map);
    return ground(p);
  }
  return { positions, indices, ground, walk };
}

export type Relief = ReturnType<typeof createRelief>;
