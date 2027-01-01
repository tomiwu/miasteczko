import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { Box, Point } from "./geometry";
import { banksAt } from "./river";
import { SCALE, TOWN, inRiver } from "./townMap";

// This test compares the town map with the pixels of the layout PNG.
// A street, a bank or a site at an invented position fails here.

type Rgb = readonly [number, number, number];
const WATER: Rgb = [128, 198, 223];
const BRIDGE: Rgb = [93, 59, 40];
const BUILDING: Rgb = [216, 207, 194];
const GROUND: Rgb = [243, 241, 223];
const STREET: readonly Rgb[] = [
  [255, 255, 255],
  [229, 215, 190],
];

// The church is the origin. These values fit the coordinate table to the PNG.
const ORIGIN = { x: 904.3, y: 384.5 };
const PIXELS_PER_METRE = 1.32;

// The value that a PNG filter adds to one byte. a is left, b is up, c is both.
function predict(filter: number, a: number, b: number, c: number): number {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  return [0, a, b, (a + b) >> 1, paeth][filter] as number;
}

// Reads an 8-bit RGBA PNG without interlace.
function readPng(path: string): (x: number, y: number) => Rgb {
  const file = readFileSync(path);
  const data: Buffer[] = [];
  for (let at = 8; at < file.length; at += file.readUInt32BE(at) + 12) {
    if (file.toString("latin1", at + 4, at + 8) === "IDAT") {
      data.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)));
    }
  }
  expect([...file.subarray(24, 29)]).toEqual([8, 6, 0, 0, 0]);
  const stride = file.readUInt32BE(16) * 4;
  const raw = inflateSync(Buffer.concat(data));
  const pixels = new Uint8Array(stride * file.readUInt32BE(20));
  for (let i = 0; i < pixels.length; i += 1) {
    const row = Math.floor(i / stride);
    const left = i % stride >= 4;
    const a = left ? pixels[i - 4]! : 0;
    const b = row > 0 ? pixels[i - stride]! : 0;
    const c = left && row > 0 ? pixels[i - stride - 4]! : 0;
    const filter = raw[row * (stride + 1)]!;
    pixels[i] = raw[i + row + 1]! + predict(filter, a, b, c);
  }
  return (x, y) => {
    const i = Math.round(y) * stride + Math.round(x) * 4;
    return [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
  };
}

const pixel = readPng("docs/concept/town-layout-map.png");

function colorAt(p: Point): Rgb {
  return pixel(
    ORIGIN.x + (p.x / SCALE) * PIXELS_PER_METRE,
    ORIGIN.y + (p.z / SCALE) * PIXELS_PER_METRE,
  );
}

function isColor(p: Point, want: Rgb): boolean {
  return colorAt(p).every((value, i) => Math.abs(value - want[i]!) <= 14);
}

// Points in a box. The steps are fractions of the half sizes, from -1 to 1.
function pointsIn(box: Box, us: number[], vs: number[]): Point[] {
  const cos = Math.cos(box.a);
  const sin = Math.sin(box.a);
  return us.flatMap((u) =>
    vs.map((v) => ({
      x: box.x + cos * u * box.hu - sin * v * box.hv,
      z: box.z + sin * u * box.hu + cos * v * box.hv,
    })),
  );
}

const steps = (count: number): number[] =>
  Array.from({ length: count }, (_, i) => (2 * i) / (count - 1) - 1);

function share(points: Point[], test: (p: Point) => boolean): number {
  return points.filter(test).length / points.length;
}

describe("town map and the layout PNG", () => {
  it("follows both banks of the river", () => {
    const points: Point[] = [];
    for (let z = TOWN.bounds.minZ + 2; z < TOWN.bounds.maxZ; z += 5) {
      const { west, east } = banksAt(TOWN.river, z);
      for (let x = west - 20; x < east + 20; x += 2) {
        points.push({ x, z });
      }
    }
    // The bridges and the label lines cover some water.
    const clear = points.filter((p) => !isColor(p, BRIDGE));
    const same = share(clear, (p) => inRiver(TOWN, p) === isColor(p, WATER));
    expect(same).toBeGreaterThan(0.95);
  });

  it.each(TOWN.crossings)("puts the $id bridge on its real line", (c) => {
    const axis = pointsIn(c.deck, steps(40), [0]);
    expect(share(axis, (p) => isColor(p, BRIDGE))).toBeGreaterThan(0.85);
  });

  // The PNG does not show the west street.
  it.each(TOWN.streets.filter((s) => s.id !== "west"))(
    "puts the $id street on its real line",
    ({ box }) => {
      const hits = steps(40).filter((u) =>
        pointsIn(box, [u], steps(11)).some((p) =>
          STREET.some((color) => isColor(p, color)),
        ),
      );
      // Each street is straight on the map. The north street has a small real curve.
      expect(hits.length / 40).toBeGreaterThan(0.8);
    },
  );

  it.each(TOWN.sites)("puts $id on a real building or in a real gap", (s) => {
    const points = pointsIn(s.boundary, steps(13), steps(13));
    if (s.type === "house") {
      expect(share(points, (p) => isColor(p, BUILDING))).toBeGreaterThan(0.6);
    } else {
      expect(share(points, (p) => isColor(p, GROUND))).toBeGreaterThan(0.97);
    }
  });

  it("puts the thermal hall on the real pool buildings", () => {
    const hall = TOWN.landmarks.find((l) => l.id === "thermal")!.parts[0]!;
    const points = pointsIn(hall, steps(13), steps(13));
    expect(share(points, (p) => isColor(p, BUILDING))).toBeGreaterThan(0.6);
  });
});
