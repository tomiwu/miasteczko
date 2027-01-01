import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  boxContains,
  boxesOverlap,
  distance,
  sidePoint,
  type Box,
  type Point,
} from "./geometry";
import { clearLine, createRouter } from "./path";
import { banksAt } from "./river";
import { createTerrain } from "./terrain";
import { createWalker, stepWalker } from "./walker";
import {
  DOOR_GAP,
  SCALE,
  TOWN,
  bankSide,
  inRiver,
  onBridge,
  solidBoxes,
  withAllSitesBuilt,
  type Landmark,
} from "./townMap";

const NORTHEAST = 1;
const SOUTHWEST = -1;

// Reads the coordinate table from the layout file. It gives metres.
function layoutTable(): Map<string, Point> {
  const text = readFileSync("docs/concept/town-layout.md", "utf8");
  const rows = text.matchAll(/^\| ([^|]+) \| (-?\d+) \| (-?\d+) \|/gm);
  return new Map(
    [...rows].map(([, name, east, north]) => [
      name as string,
      { x: Number(east), z: Number(north) },
    ]),
  );
}

// Returns a map box centre in real metres (east, north).
function metresOf(box: Box): Point {
  return { x: box.x / SCALE, z: -box.z / SCALE };
}

function landmark(id: Landmark["id"]): Landmark {
  return TOWN.landmarks.find((l) => l.id === id) as Landmark;
}

// Points along a route, at most one unit apart.
function walkLine(route: Point[]): Point[] {
  return route.slice(1).flatMap((to, i) => {
    const from = route[i] as Point;
    const count = Math.ceil(distance(from, to)) + 1;
    return Array.from({ length: count }, (_, k) => ({
      x: from.x + ((to.x - from.x) * k) / count,
      z: from.z + ((to.z - from.z) * k) / count,
    }));
  });
}

// True if the river touches a box. The margin grows the river.
function touchesRiver(box: Box, margin: number): boolean {
  const steps = [-1, -0.5, 0, 0.5, 1];
  return steps.some((u) =>
    steps.some((v) => {
      const x =
        box.x + Math.cos(box.a) * u * box.hu - Math.sin(box.a) * v * box.hv;
      const z =
        box.z + Math.sin(box.a) * u * box.hu + Math.cos(box.a) * v * box.hv;
      const { west, east } = banksAt(TOWN.river, z);
      return x >= west - margin && x <= east + margin;
    }),
  );
}

const terrain = createTerrain(TOWN);

describe("town map and the layout file", () => {
  const table = layoutTable();
  const places: [string, Box][] = [
    ["Brick church", landmark("church").parts[0] as Box],
    ["Church bell tower", landmark("tower").parts[0] as Box],
    ["Market square", TOWN.square],
    ["Town hall", landmark("townhall").parts[0] as Box],
    ["Castle", landmark("castle").parts[0] as Box],
    ["Castle round tower", landmark("castle").parts[1] as Box],
    ["Pedestrian bridge", TOWN.crossings[0]!.deck],
    ["Sandy beach", TOWN.beach],
    ["Road bridge", TOWN.crossings[1]!.deck],
    [
      "Thermal park",
      TOWN.protectedAreas.find((a) => a.id === "thermal-park")!.box,
    ],
  ];

  it.each(places)("puts %s at the table position", (name, box) => {
    const want = table.get(name) as Point;
    expect(want).toBeDefined();
    expect(distance(metresOf(box), want)).toBeLessThan(0.5);
  });

  it("keeps the real distances between places", () => {
    const at = (name: string): Point =>
      metresOf(places.find((p) => p[0] === name)![1]);
    const near = (a: string, b: string, metres: number): void =>
      expect(distance(at(a), at(b))).toBeCloseTo(metres, -1);
    near("Brick church", "Church bell tower", 40);
    near("Brick church", "Market square", 100);
    near("Market square", "Town hall", 160);
    near("Brick church", "Castle", 270);
    near("Brick church", "Pedestrian bridge", 230);
    near("Castle", "Thermal park", 265);
    near("Pedestrian bridge", "Road bridge", 440);
  });

  it("puts the old town on the northeast bank and the thermal park across the river", () => {
    const side = (box: Box): number => bankSide(TOWN, box);
    expect(side(landmark("church").parts[0] as Box)).toBe(NORTHEAST);
    expect(side(landmark("tower").parts[0] as Box)).toBe(NORTHEAST);
    expect(side(TOWN.square)).toBe(NORTHEAST);
    expect(side(landmark("townhall").parts[0] as Box)).toBe(NORTHEAST);
    for (const box of [
      ...landmark("castle").parts,
      landmark("thermal").parts[0] as Box,
      TOWN.beach,
      TOWN.park,
      ...TOWN.pools,
    ]) {
      expect(side(box)).toBe(SOUTHWEST);
    }
  });

  it("puts the bell tower between the church and the market square, apart from both", () => {
    const church = metresOf(landmark("church").parts[0] as Box);
    const square = metresOf(TOWN.square);
    const tower = metresOf(landmark("tower").parts[0] as Box);
    const along =
      ((tower.x - church.x) * (square.x - church.x) +
        (tower.z - church.z) * (square.z - church.z)) /
      distance(church, square) ** 2;
    expect(along).toBeGreaterThan(0.2);
    expect(along).toBeLessThan(0.6);
    const [churchBody, towerBody] = [
      landmark("church").parts[0] as Box,
      landmark("tower").parts[0] as Box,
    ];
    expect(boxesOverlap(churchBody, towerBody, 2)).toBe(false);
    expect(boxesOverlap(towerBody, TOWN.square)).toBe(false);
    // The market square has no building in the middle.
    expect(terrain.canStand(TOWN.square)).toBe(true);
  });

  it("keeps landmarks out of the river and off each other", () => {
    const all = TOWN.landmarks.flatMap((l) => l.parts);
    for (const box of all) {
      expect(touchesRiver(box, 1)).toBe(false);
    }
    expect(boxesOverlap(landmark("church").parts[0]!, TOWN.square)).toBe(false);
    expect(boxesOverlap(landmark("thermal").parts[0]!, TOWN.pools[0]!)).toBe(
      false,
    );
  });

  it("makes each crossing span the whole river", () => {
    for (const { deck } of TOWN.crossings) {
      const ends = [1, -1].map((s) => ({
        x: deck.x + Math.cos(deck.a) * deck.hu * s,
        z: deck.z + Math.sin(deck.a) * deck.hu * s,
      }));
      expect(ends.map((e) => bankSide(TOWN, e)).sort()).toEqual([-1, 1]);
      expect(ends.every((e) => !inRiver(TOWN, e))).toBe(true);
      expect(onBridge(TOWN, deck)).toBe(true);
    }
    expect(TOWN.crossings.map((c) => c.id)).toEqual(["pedestrian", "road"]);
  });

  it("keeps the wooden castle bridge on the castle bank", () => {
    const approach = TOWN.castleApproach;
    expect(TOWN.crossings.map((c) => c.deck)).not.toContain(approach);
    expect(touchesRiver(approach, 1)).toBe(false);
    expect(bankSide(TOWN, approach)).toBe(SOUTHWEST);
    expect(boxesOverlap(approach, landmark("castle").parts[0]!, 0.01)).toBe(
      true,
    );
    const door = landmark("castle").door;
    expect(boxContains(approach, door, 0.1)).toBe(true);
    expect(terrain.canStand(door)).toBe(true);
  });

  it("keeps the castle and its approach inside the park on dry land", () => {
    expect(touchesRiver(TOWN.park, 0)).toBe(false);
    for (const box of [...landmark("castle").parts, TOWN.castleApproach]) {
      for (const u of [-box.hu, box.hu]) {
        for (const v of [-box.hv, box.hv]) {
          const corner = {
            x: box.x + u * Math.cos(box.a) - v * Math.sin(box.a),
            z: box.z + u * Math.sin(box.a) + v * Math.cos(box.a),
          };
          expect(boxContains(TOWN.park, corner)).toBe(true);
        }
      }
    }
  });

  it("keeps houses, gardens and trees off the streets, bridges and landmarks", () => {
    const open = [
      ...TOWN.streets.map((s) => s.box),
      ...TOWN.crossings.map((c) => c.deck),
      ...TOWN.landmarks.flatMap((l) => l.parts),
      TOWN.castleApproach,
    ];
    for (const box of [...TOWN.market, ...TOWN.gardens, ...TOWN.trees]) {
      expect(touchesRiver(box, 0)).toBe(false);
      for (const area of open) expect(boxesOverlap(box, area)).toBe(false);
    }
  });

  it("starts on the market square", () => {
    expect(boxContains(TOWN.square, TOWN.spawn)).toBe(true);
    expect(terrain.canStand(TOWN.spawn)).toBe(true);
  });

  it("keeps the town compact and lines both banks with trees", () => {
    expect(distance(TOWN.square, landmark("castle").door)).toBeLessThan(100);
    expect(TOWN.market.length).toBeGreaterThan(60);
    for (const side of [NORTHEAST, SOUTHWEST]) {
      const near = TOWN.trees.filter((t) => {
        const bank = banksAt(TOWN.river, t.z);
        const edge = side === NORTHEAST ? bank.east : bank.west;
        return bankSide(TOWN, t) === side && Math.abs(t.x - edge) < 9;
      });
      expect(near.length).toBeGreaterThan(25);
    }
  });

  it("keeps a route to each new front door on the old town bank", () => {
    const router = createRouter(createTerrain(withAllSitesBuilt(TOWN)));
    for (const b of TOWN.market) {
      expect(bankSide(TOWN, b)).toBe(NORTHEAST);
      const door = sidePoint(b, "S", DOOR_GAP);
      expect(router.route(TOWN.spawn, door)?.at(-1)).toEqual(door);
    }
  });
});

describe("home sites", () => {
  const houses = TOWN.sites.filter((s) => s.type === "house");
  const plots = TOWN.sites.filter((s) => s.type === "plot");
  const router = createRouter(terrain);

  it("has free houses and building plots with stable unique IDs", () => {
    expect(houses.length).toBeGreaterThanOrEqual(3);
    expect(plots.length).toBeGreaterThanOrEqual(3);
    const ids = TOWN.sites.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("house-north-1");
    expect(ids).toContain("plot-south-1");
    for (const site of TOWN.sites) {
      expect(site.id.startsWith(`${site.type}-${site.street}-`)).toBe(true);
    }
  });

  it("gives streets, crossings and landmarks different IDs", () => {
    const ids = [...TOWN.streets, ...TOWN.crossings, ...TOWN.landmarks].map(
      (place) => place.id,
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps each house solid and each plot empty", () => {
    for (const house of houses) {
      expect(terrain.walkable(house.boundary)).toBe(false);
      expect(solidBoxes(TOWN)).toContain(house.boundary);
    }
    for (const plot of plots) {
      expect(terrain.canStand(plot.boundary)).toBe(true);
      expect(solidBoxes(TOWN)).not.toContain(plot.boundary);
    }
  });

  it("keeps every site clear of protected areas, routes and other sites", () => {
    for (const site of TOWN.sites) {
      expect(touchesRiver(site.boundary, 3)).toBe(false);
      for (const area of TOWN.protectedAreas) {
        expect(boxesOverlap(site.boundary, area.box)).toBe(false);
      }
      for (const other of TOWN.sites.filter((s) => s !== site)) {
        expect(boxesOverlap(site.boundary, other.boundary)).toBe(false);
      }
      for (const solid of solidBoxes(TOWN).filter((b) => b !== site.boundary)) {
        expect(boxesOverlap(site.boundary, solid)).toBe(false);
      }
      expect(bankSide(TOWN, site.boundary)).toBe(NORTHEAST);
    }
  });

  it("puts each door on a street, outside the boundary", () => {
    for (const site of TOWN.sites) {
      expect(boxContains(site.boundary, site.door)).toBe(false);
      expect(boxContains(site.boundary, site.door, 1.5)).toBe(true);
      expect(terrain.canStand(site.door)).toBe(true);
      const street = TOWN.streets.find((s) => s.id === site.street)!.box;
      // The nearest point on the street axis.
      const cos = Math.cos(street.a);
      const sin = Math.sin(street.a);
      const along =
        (site.door.x - street.x) * cos + (site.door.z - street.z) * sin;
      expect(Math.abs(along)).toBeLessThan(street.hu);
      const onStreet = {
        x: street.x + cos * along,
        z: street.z + sin * along,
      };
      expect(clearLine(terrain, site.door, onStreet)).toBe(true);
    }
  });

  it("gives a route from the market square to each place, also with a house on each plot", () => {
    const builtTerrain = createTerrain(withAllSitesBuilt(TOWN));
    const full = createRouter(builtTerrain);
    const places: [string, Point][] = [
      ...TOWN.landmarks.map((l): [string, Point] => [l.id, l.door]),
      ...TOWN.sites.map((s): [string, Point] => [s.id, s.door]),
      ["beach", TOWN.beach],
      ["park", { x: TOWN.park.x + TOWN.park.hu, z: TOWN.park.z }],
    ];
    for (const [name, place] of places) {
      // A route that plans for houses stays off every site.
      const built = full.route(TOWN.spawn, place) ?? [];
      for (const p of walkLine([TOWN.spawn, ...built])) {
        expect(TOWN.sites.some((s) => boxContains(s.boundary, p))).toBe(false);
      }
      for (const [planner, ground] of [
        [router, terrain],
        [full, builtTerrain],
      ] as const) {
        const walker = createWalker(ground);
        walker.route = planner.route(TOWN.spawn, place) ?? [];
        const idle = { forward: 0, turn: 0 };
        for (let i = 0; walker.route.length && i < 30 * 120; i++) {
          stepWalker(ground, walker, idle, 1 / 30);
        }
        expect(distance(walker, place), name).toBeLessThan(0.05);
      }
    }
  });
});
