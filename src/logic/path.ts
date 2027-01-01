import { distance, type Point } from "./geometry";
import type { Terrain } from "./terrain";
import { bankSide, onBridge, type Crossing } from "./townMap";

const CELL = 1;
const SEARCH_RADIUS = 40;
const LINE_STEP = 0.3;
// Many cells on open ground have the same score. This weight prefers the goal.
const GOAL_WEIGHT = 1.01;
// A crossing starts this far inside the end of its deck.
const DECK_INSET = 1;
const NEIGHBOURS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

// True if the character can walk straight from one point to the other.
export function clearLine(terrain: Terrain, from: Point, to: Point): boolean {
  if (!terrain.clearOfSolids(from, to)) {
    return false;
  }
  const steps = Math.ceil(distance(from, to) / LINE_STEP);
  return Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((t) =>
    terrain.canStand({
      x: from.x + (to.x - from.x) * t,
      z: from.z + (to.z - from.z) * t,
    }),
  );
}

// A grid of cells. It checks each cell once, when a search first needs it.
class Grid {
  readonly cols: number;
  readonly rows: number;
  private readonly state: Int8Array;

  constructor(private readonly terrain: Terrain) {
    const { bounds } = terrain.map;
    this.cols = Math.ceil((bounds.maxX - bounds.minX) / CELL);
    this.rows = Math.ceil((bounds.maxZ - bounds.minZ) / CELL);
    this.state = new Int8Array(this.cols * this.rows);
  }

  cellOf(p: Point): [number, number] {
    const { bounds } = this.terrain.map;
    return [
      Math.floor((p.x - bounds.minX) / CELL),
      Math.floor((p.z - bounds.minZ) / CELL),
    ];
  }

  centre(index: number): Point {
    const { bounds } = this.terrain.map;
    return {
      x: bounds.minX + ((index % this.cols) + 0.5) * CELL,
      z: bounds.minZ + (Math.floor(index / this.cols) + 0.5) * CELL,
    };
  }

  // Returns -1 for a cell outside the grid.
  index(col: number, row: number): number {
    const outside = col < 0 || row < 0 || col >= this.cols || row >= this.rows;
    return outside ? -1 : col + row * this.cols;
  }

  open(index: number): boolean {
    if (index < 0) {
      return false;
    }
    if (this.state[index] === 0) {
      this.state[index] = this.terrain.canStand(this.centre(index)) ? 1 : 2;
    }
    return this.state[index] === 1;
  }

  // Returns the open cell in one square ring that is closest to a point.
  private nearestInRing(
    p: Point,
    radius: number,
    connect: boolean,
  ): [number, number] {
    const [col, row] = this.cellOf(p);
    const ring: number[] = [];
    for (let dc = -radius; dc <= radius; dc += 1) {
      for (let dr = -radius; dr <= radius; dr += 1) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) === radius) {
          ring.push(this.index(col + dc, row + dr));
        }
      }
    }
    return ring
      .filter((index) => this.open(index))
      .filter(
        (index) => !connect || clearLine(this.terrain, p, this.centre(index)),
      )
      .map((index): [number, number] => [
        index,
        distance(p, this.centre(index)),
      ])
      .reduce<[number, number]>(
        (a, b) => (b[1] < a[1] ? b : a),
        [-1, Infinity],
      );
  }

  // Returns the open cell closest to a point. It returns -1 if none is near.
  nearestOpen(p: Point, connect = false): number {
    for (let radius = 0; radius <= SEARCH_RADIUS; radius += 1) {
      const [index] = this.nearestInRing(p, radius, connect);
      if (index >= 0) {
        return index;
      }
    }
    return -1;
  }

  // Lists the cells that a step from one cell can reach, with the step cost.
  steps(index: number): [number, number][] {
    const col = index % this.cols;
    const row = Math.floor(index / this.cols);
    return NEIGHBOURS.filter(([dc, dr]) => this.canStep(col, row, dc, dr)).map(
      ([dc, dr]): [number, number] => [
        this.index(col + dc, row + dr),
        dc !== 0 && dr !== 0 ? Math.SQRT2 : 1,
      ],
    );
  }

  // A diagonal step must not cut the corner of a wall.
  private canStep(col: number, row: number, dc: number, dr: number): boolean {
    const straight = dc === 0 || dr === 0;
    const next = this.index(col + dc, row + dr);
    return (
      this.open(next) &&
      (straight || this.cornersOpen(col, row, dc, dr)) &&
      this.terrain.clearOfSolids(
        this.centre(this.index(col, row)),
        this.centre(next),
      )
    );
  }

  private cornersOpen(
    col: number,
    row: number,
    dc: number,
    dr: number,
  ): boolean {
    return (
      this.open(this.index(col + dc, row)) &&
      this.open(this.index(col, row + dr))
    );
  }
}

// A binary heap of cells. The cell with the lowest score comes out first.
class Heap {
  private readonly scores: number[] = [];
  private readonly cells: number[] = [];

  get length(): number {
    return this.cells.length;
  }

  private swap(a: number, b: number): void {
    [this.scores[a], this.scores[b]] = [this.scores[b]!, this.scores[a]!];
    [this.cells[a], this.cells[b]] = [this.cells[b]!, this.cells[a]!];
  }

  push(score: number, cell: number): void {
    let i = this.cells.push(cell) - 1;
    this.scores[i] = score;
    while (i > 0 && this.scores[(i - 1) >> 1]! > score) {
      this.swap(i, (i - 1) >> 1);
      i = (i - 1) >> 1;
    }
  }

  private smallerChild(i: number): number {
    const left = 2 * i + 1;
    const rightWins =
      left + 1 < this.cells.length &&
      this.scores[left + 1]! < this.scores[left]!;
    return rightWins ? left + 1 : left;
  }

  pop(): number {
    const top = this.cells[0] as number;
    const lastScore = this.scores.pop() as number;
    const lastCell = this.cells.pop() as number;
    if (this.cells.length > 0) {
      this.scores[0] = lastScore;
      this.cells[0] = lastCell;
      this.sink(0);
    }
    return top;
  }

  private sink(start: number): void {
    let i = start;
    let child = this.smallerChild(i);
    while (child < this.cells.length && this.scores[child]! < this.scores[i]!) {
      this.swap(i, child);
      i = child;
      child = this.smallerChild(i);
    }
  }
}

function octile(a: Point, b: Point): number {
  const dx = Math.abs(a.x - b.x);
  const dz = Math.abs(a.z - b.z);
  return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
}

// Walks the parent links back from the goal. Returns cell centres.
function trace(grid: Grid, parent: Int32Array, goal: number): Point[] {
  const cells: Point[] = [];
  for (let i = goal; i >= 0; i = parent[i] as number) {
    cells.push(grid.centre(i));
  }
  return cells.reverse();
}

interface SearchState {
  cost: Map<number, number>;
  parent: Int32Array;
  heap: Heap;
  goalPoint: Point;
}

// Adds the cells next to a cell to the search, if the new way is shorter.
function expand(grid: Grid, state: SearchState, current: number): void {
  for (const [next, step] of grid.steps(current)) {
    const total = (state.cost.get(current) as number) + step;
    if (total < (state.cost.get(next) ?? Infinity)) {
      state.cost.set(next, total);
      state.parent[next] = current;
      const rest = octile(grid.centre(next), state.goalPoint) * GOAL_WEIGHT;
      state.heap.push(total + rest, next);
    }
  }
}

// A* search. The grid has a fixed number of cells, so the search always ends.
function search(grid: Grid, start: number, goal: number): Point[] | null {
  const parent = new Int32Array(grid.cols * grid.rows).fill(-1);
  const heap = new Heap();
  const state: SearchState = {
    cost: new Map([[start, 0]]),
    parent,
    heap,
    goalPoint: grid.centre(goal),
  };
  // The heap can hold a cell more than once. Only the first one is useful.
  const done = new Uint8Array(grid.cols * grid.rows);
  heap.push(0, start);
  while (heap.length > 0) {
    const current = heap.pop();
    if (current === goal) {
      return trace(grid, parent, goal);
    }
    if (done[current] === 0) {
      done[current] = 1;
      expand(grid, state, current);
    }
  }
  return null;
}

// Finds a far point that the character can walk straight to. The jumps get
// smaller by half, so a long route needs only a few line checks.
function farthest(
  terrain: Terrain,
  anchor: Point,
  points: Point[],
  first: number,
): number {
  let reach = first;
  for (let jump = points.length >> 1; jump > 0; jump >>= 1) {
    const next = points[reach + jump];
    if (next && clearLine(terrain, anchor, next)) {
      reach += jump;
    }
  }
  return reach;
}

// Removes waypoints when the character can walk straight past them.
function smooth(terrain: Terrain, from: Point, points: Point[]): Point[] {
  const route: Point[] = [];
  let anchor = from;
  let next = 0;
  while (next < points.length) {
    const reach = farthest(terrain, anchor, points, next);
    anchor = points[reach] as Point;
    route.push(anchor);
    next = reach + 1;
  }
  return route;
}

// The two ends of a deck. Both are on land, just inside the deck.
export function deckEnds(crossing: Crossing): [Point, Point] {
  const { deck } = crossing;
  const reach = deck.hu - DECK_INSET;
  const cos = Math.cos(deck.a);
  const sin = Math.sin(deck.a);
  return [
    { x: deck.x + cos * reach, z: deck.z + sin * reach },
    { x: deck.x - cos * reach, z: deck.z - sin * reach },
  ];
}

export interface Router {
  // Returns waypoints to the target or to the nearest ground. Null if none.
  route(from: Point, to: Point): Point[] | null;
}

export function createRouter(terrain: Terrain): Router {
  const grid = new Grid(terrain);
  const { map } = terrain;

  // Returns a walk on one bank, as waypoints after the start point.
  const local = (from: Point, to: Point): Point[] | null => {
    if (clearLine(terrain, from, to)) {
      return [to];
    }
    const start = grid.nearestOpen(from, true);
    const goal = grid.nearestOpen(to, true);
    const cells = start < 0 || goal < 0 ? null : search(grid, start, goal);
    return cells && smooth(terrain, from, [...cells, to]);
  };

  // Picks the crossing with the shortest estimated walk. Returns its two ends.
  const bestCrossing = (from: Point, to: Point): [Point, Point] => {
    const options = map.crossings
      .map(deckEnds)
      .flatMap(
        ([a, b]) =>
          [
            [a, b],
            [b, a],
          ] as [Point, Point][],
      )
      .filter(([entry]) => bankSide(map, entry) === bankSide(map, from));
    const cost = ([entry, exit]: [Point, Point]): number =>
      distance(from, entry) + distance(entry, exit) + distance(exit, to);
    return options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  };

  const across = (from: Point, to: Point): Point[] | null => {
    const [entry, exit] = bestCrossing(from, to);
    const first = local(from, entry);
    const second = local(exit, to);
    return first && second && [...first, exit, ...second];
  };

  // A click in the water or in a wall ends on the nearest ground.
  const landing = (to: Point): Point | null => {
    if (terrain.canStand(to)) {
      return to;
    }
    const goal = grid.nearestOpen(to);
    return goal < 0 ? null : grid.centre(goal);
  };

  return {
    route(from, to): Point[] | null {
      const end = landing(to);
      if (!end) {
        return null;
      }
      const sameBank = bankSide(map, from) === bankSide(map, end);
      const deck = onBridge(map, from) || onBridge(map, end);
      return sameBank || deck ? local(from, end) : across(from, end);
    },
  };
}
