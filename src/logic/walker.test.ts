import { describe, expect, it } from "vitest";
import { distance, type Point } from "./geometry";
import { createRouter, deckEnds, type Router } from "./path";
import { banksAt } from "./river";
import { createTerrain, type Terrain } from "./terrain";
import { SCALE, TOWN, bankSide, inRiver, onBridge } from "./townMap";
import {
  WALK_SPEED,
  angleDelta,
  createWalker,
  isWalking,
  stepWalker,
  walkTo,
  type Controls,
  type Walker,
} from "./walker";

const terrain = createTerrain(TOWN);
const router = createRouter(terrain);
const DT = 1 / 30;
const IDLE: Controls = { forward: 0, turn: 0 };
const FORWARD: Controls = { forward: 1, turn: 0 };

// A point next to the east bank, south of the pedestrian bridge. Negative values are water.
function fromEastBank(offset: number): Point {
  const z = 260 * SCALE;
  return { x: banksAt(TOWN.river, z).east + offset, z };
}

function facing(from: Point, to: Point): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

// Steps the walker. The character must stay on ground or on a bridge each time.
function run(walker: Walker, controls: Controls, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) {
    stepWalker(terrain, walker, controls, DT);
    expect(terrain.canStand(walker)).toBe(true);
    expect(!inRiver(TOWN, walker) || onBridge(TOWN, walker)).toBe(true);
  }
}

// Follows the click route to its end. Returns the seconds it took.
function follow(walker: Walker, limit = 120): number {
  let time = 0;
  while (walker.route.length > 0 && time < limit) {
    run(walker, IDLE, DT);
    time += DT;
  }
  return time;
}

describe("walker with the arrow keys", () => {
  it("starts on the market square and faces the church", () => {
    const walker = createWalker(terrain);
    expect(walker).toMatchObject({
      x: TOWN.spawn.x,
      z: TOWN.spawn.z,
      route: [],
    });
    expect(walker.heading).toBe(TOWN.spawnHeading);
  });

  it("walks ahead, turns and stands still without keys", () => {
    const walker = createWalker(terrain);
    const start = { ...walker };
    run(walker, IDLE, 1);
    expect(walker).toEqual(start);
    run(walker, FORWARD, 0.49);
    expect(distance(walker, start)).toBeCloseTo(WALK_SPEED * 0.5, 1);
    const heading = walker.heading;
    run(walker, { forward: 0, turn: 1 }, 0.5);
    expect(walker.heading).toBeGreaterThan(heading);
    run(walker, { forward: -1, turn: -1 }, 0.5);
    expect(isWalking(walker, FORWARD)).toBe(true);
    expect(isWalking(walker, IDLE)).toBe(false);
  });

  it("slides along a wall and does not enter it", () => {
    const [house] = TOWN.sites.filter((s) => s.type === "house");
    const door = house!.door;
    const walker: Walker = {
      ...createWalker(terrain),
      x: door.x,
      z: door.z,
      heading: 0,
    };
    // Walk into the house at a slant from every side.
    for (let heading = 0; heading < 6.3; heading += 0.7) {
      walker.heading = heading;
      run(walker, FORWARD, 1);
    }
    expect(terrain.walkable(house!.boundary)).toBe(false);
  });

  it("stops at the river edge", () => {
    const start = fromEastBank(2);
    const walker: Walker = {
      ...createWalker(terrain),
      ...start,
      heading: facing(start, fromEastBank(-10)),
    };
    run(walker, FORWARD, 6);
    expect(bankSide(TOWN, walker)).toBe(1);
    expect(inRiver(TOWN, walker)).toBe(false);
    // The character stands next to the water, less than one step from it.
    expect(distance(walker, start)).toBeGreaterThan(0.1);
  });

  it("crosses the river on each bridge", () => {
    for (const crossing of TOWN.crossings) {
      const [from, to] = deckEnds(crossing);
      const walker: Walker = {
        ...createWalker(terrain),
        ...from,
        heading: facing(from, to),
      };
      const before = bankSide(TOWN, walker);
      run(walker, FORWARD, distance(from, to) / WALK_SPEED + 0.3);
      expect(bankSide(TOWN, walker)).toBe(-before);
    }
  });
});

describe("walker with clicks", () => {
  it.each(TOWN.crossings)("walks across the $id bridge", (crossing) => {
    const [from, to] = deckEnds(crossing);
    const walker = { ...createWalker(terrain), ...from };
    expect(walkTo(router, walker, to)).toBe(true);
    follow(walker, distance(from, to) / WALK_SPEED + 1);
    expect(distance(walker, to)).toBeLessThan(0.01);
  });

  it("walks to a door on the same bank", () => {
    const walker = createWalker(terrain);
    const door = TOWN.landmarks[0]!.door;
    expect(walkTo(router, walker, door)).toBe(true);
    expect(isWalking(walker, IDLE)).toBe(true);
    follow(walker);
    expect(distance(walker, door)).toBeLessThan(0.1);
  });

  it("uses a bridge to reach the other bank", () => {
    for (const id of ["castle", "thermal"] as const) {
      const walker = createWalker(terrain);
      const door = TOWN.landmarks.find((l) => l.id === id)!.door;
      expect(walkTo(router, walker, door)).toBe(true);
      const crossed = walker.route.some((p) => onBridge(TOWN, p));
      expect(crossed).toBe(true);
      follow(walker);
      expect(distance(walker, door)).toBeLessThan(0.1);
      expect(bankSide(TOWN, walker)).toBe(-1);
    }
  });

  it("finds a route between the far corners of one bank", () => {
    // These long routes check many cells. A search limit must not stop them.
    const point = (east: number, south: number) => ({
      x: east * SCALE,
      z: south * SCALE,
    });
    const pairs: [Point, Point][] = [
      [point(334, -93), point(80, 644)],
      [point(102, -157), point(348, 582)],
      [point(352, -139), point(137, 628)],
    ];
    for (const [from, to] of pairs) {
      // Count the ground checks. Too many checks stop the game after a click.
      let checks = 0;
      const counted = createRouter({
        ...terrain,
        canStand(p) {
          checks += 1;
          return terrain.canStand(p);
        },
      });
      const route = counted.route(from, to);
      expect(route?.[route.length - 1]).toEqual(to);
      expect(checks).toBeLessThan(80_000);
    }
  });

  it("walks back across the river to the market square", () => {
    const door = TOWN.landmarks.find((l) => l.id === "castle")!.door;
    const walker: Walker = { ...createWalker(terrain), ...door };
    walkTo(router, walker, TOWN.spawn);
    follow(walker);
    expect(distance(walker, TOWN.spawn)).toBeLessThan(0.1);
  });

  it("continues from the middle of a bridge", () => {
    const [from, to] = deckEnds(TOWN.crossings[0]!);
    const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
    const walker: Walker = { ...createWalker(terrain), ...middle };
    walkTo(router, walker, TOWN.spawn);
    follow(walker);
    expect(distance(walker, TOWN.spawn)).toBeLessThan(0.1);
  });

  it("walks to the bank when the click is on the water", () => {
    const walker = createWalker(terrain);
    const water = fromEastBank(-20 * SCALE);
    expect(walkTo(router, walker, water)).toBe(true);
    const end = walker.route[walker.route.length - 1] as Point;
    expect(terrain.canStand(end)).toBe(true);
    expect(inRiver(TOWN, end)).toBe(false);
    follow(walker);
    expect(distance(walker, water)).toBeLessThan(20 * SCALE + 1.5);
    expect(inRiver(TOWN, walker)).toBe(false);
  });

  it("does not turn a click outside the town into a route into the wall", () => {
    const walker = createWalker(terrain);
    expect(walkTo(router, walker, { x: 5000, z: 5000 })).toBe(false);
    expect(walker.route).toEqual([]);
  });

  it("cancels the route when a key is pressed", () => {
    const walker = createWalker(terrain);
    walkTo(router, walker, TOWN.landmarks[0]!.door);
    run(walker, { forward: 0, turn: 1 }, DT);
    expect(walker.route).toEqual([]);
  });

  it("stays in place when the click is on the walker", () => {
    const walker = createWalker(terrain);
    walkTo(router, walker, walker);
    follow(walker);
    expect(distance(walker, TOWN.spawn)).toBeLessThan(0.1);
  });
});

describe("router limits", () => {
  const fakeTerrain = (stand: (p: Point) => boolean): Terrain => ({
    map: TOWN,
    walkable: stand,
    canStand: stand,
    clearOfSolids: () => true,
  });

  it("returns no route when no ground is near", () => {
    const none = createRouter(fakeTerrain(() => false));
    expect(none.route(TOWN.spawn, TOWN.spawn)).toBeNull();
  });

  it("returns no route between two islands", () => {
    const a = TOWN.spawn;
    const b = { x: a.x + 20, z: a.z };
    const islands = createRouter(
      fakeTerrain((p) => distance(p, a) < 3 || distance(p, b) < 3),
    );
    expect(islands.route(a, b)).toBeNull();
  });

  it("measures an angle difference across the turn point", () => {
    expect(angleDelta(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(angleDelta(0, 1)).toBeCloseTo(1);
  });

  it("reports no route from a router that fails", () => {
    const broken: Router = { route: () => null };
    const walker = createWalker(terrain);
    expect(walkTo(broken, walker, TOWN.spawn)).toBe(false);
  });
});

describe("walking speed and frame rate", () => {
  // A fixed input sequence. Each part lasts a whole number of frames at each rate.
  // Stay on free ground. A slide along the fountain depends on the frame length.
  const SEQUENCE: [Controls, number][] = [
    [FORWARD, 0.5],
    [{ forward: 0, turn: 1 }, 1],
    [FORWARD, 0.5],
    [{ forward: -1, turn: 0 }, 0.5],
    [IDLE, 0.5],
  ];

  function play(fps: number): Walker {
    const walker = createWalker(terrain);
    for (const [controls, seconds] of SEQUENCE) {
      for (let i = 0; i < seconds * fps; i += 1) {
        stepWalker(terrain, walker, controls, 1 / fps);
      }
    }
    return walker;
  }

  it("ends the key sequence at the same place at 30, 60 and 144 frames a second", () => {
    const slow = play(30);
    expect(distance(slow, TOWN.spawn)).toBeGreaterThan(3);
    for (const fps of [60, 144]) {
      const fast = play(fps);
      expect(distance(fast, slow)).toBeLessThan(1e-6);
      expect(angleDelta(fast.heading, slow.heading)).toBeCloseTo(0, 6);
    }
  });

  it("walks one click route in the same time at two frame rates", () => {
    const door = TOWN.landmarks[0]!.door;
    const arrive = (fps: number): number => {
      const walker = createWalker(terrain);
      walkTo(router, walker, door);
      let frames = 0;
      while (walker.route.length > 0 && frames < fps * 120) {
        stepWalker(terrain, walker, IDLE, 1 / fps);
        frames += 1;
      }
      expect(distance(walker, door)).toBeLessThan(0.01);
      return frames / fps;
    };
    expect(Math.abs(arrive(30) - arrive(60))).toBeLessThan(0.1);
  });

  it("stops on arrival and stays on the target", () => {
    const walker = createWalker(terrain);
    walkTo(router, walker, { x: walker.x - 10, z: walker.z });
    const goal = walker.route.at(-1)!;
    follow(walker);
    const end = { x: walker.x, z: walker.z };
    run(walker, IDLE, 1);
    expect(walker.route).toEqual([]);
    expect(distance(walker, end)).toBe(0);
    expect(distance(walker, goal)).toBeLessThan(0.01);
  });
});
