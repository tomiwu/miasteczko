import { describe, expect, it } from "vitest";
import { sidePoint } from "./geometry";
import { metres, origin, spacing } from "./heightGrid";
import { createRelief, sampleHeight, WATER_LEVEL } from "./heights";
import { banksAt } from "./river";
import { inRiver, SCALE, TOWN } from "./townMap";

const gridPoint = (column: number, row: number) => ({
  x: origin.x + column * spacing.x,
  z: origin.z + row * spacing.z,
});

describe("source heights", () => {
  it("uses all 64 rows from north to south and scales the values once", () => {
    expect(metres).toHaveLength(64);
    for (const [j, row] of metres.entries()) {
      expect(row).toHaveLength(64);
      for (const [i, y] of row.entries()) {
        expect(sampleHeight(gridPoint(i, j))).toBeCloseTo(y * SCALE, 10);
      }
    }
    expect(sampleHeight({ x: -89, z: -46 })).toBeCloseTo(0.6 * SCALE);
    expect(sampleHeight({ x: 97, z: 182 })).toBeCloseTo(-2.2 * SCALE);
    expect(sampleHeight(gridPoint(1, 34))).toBeCloseTo(4.8 * SCALE);
  });

  it("interpolates first across and then down", () => {
    const north = 0.6 * 0.75 + 1.2 * 0.25;
    const south = 0.8 * 0.75 + 1.2 * 0.25;
    expect(sampleHeight(gridPoint(0.25, 0.6))).toBeCloseTo(
      (north * 0.4 + south * 0.6) * SCALE,
      10,
    );
  });

  it("clamps each coordinate separately beyond the map", () => {
    expect(sampleHeight(gridPoint(-8, 0.5))).toBeCloseTo(0.7 * SCALE);
    expect(sampleHeight(gridPoint(64, 0.5))).toBeCloseTo(-0.75 * SCALE);
    expect(sampleHeight(gridPoint(0.5, -4))).toBeCloseTo(0.9 * SCALE);
    expect(sampleHeight(gridPoint(51, 110))).toBeCloseTo(-2.3 * SCALE);
    expect(sampleHeight(gridPoint(100, -30))).toBeCloseTo(-0.7 * SCALE);
  });
});

describe("walk surface", () => {
  const relief = createRelief(TOWN);
  it("keeps the bed below the banks along the full river", () => {
    for (let z = -46; z <= 182; z++) {
      const { west, east } = banksAt(TOWN.river, z);
      const bed = relief.ground({ x: (west + east) / 2, z });
      expect(bed).toBeLessThan(WATER_LEVEL);
      expect(relief.ground({ x: west - 0.5, z })).toBeGreaterThan(bed);
      expect(relief.ground({ x: east + 0.5, z })).toBeGreaterThan(bed);
    }
  });

  it("slopes down across the beach to the water", () => {
    const { z } = TOWN.beach;
    const { west } = banksAt(TOWN.river, z);
    const sand = (d: number) => relief.ground({ x: west - d, z });
    expect(sand(5)).toBeGreaterThan(sand(2));
    expect(sand(2)).toBeGreaterThan(sand(0));
    expect(sand(0)).toBeCloseTo(WATER_LEVEL);
    expect(sand(-1)).toBeLessThan(WATER_LEVEL);
  });

  it.each(TOWN.crossings)(
    "raises the $id deck and grades both ramps",
    ({ deck }) => {
      const clearance = relief.walk(deck) - WATER_LEVEL;
      expect(clearance).toBeGreaterThanOrEqual(0.8);
      expect(clearance).toBeLessThanOrEqual(1.2);
      const span = Array.from({ length: 40 }, (_, i) =>
        sidePoint(deck, "W", (-i * deck.hu) / 20),
      );
      const overWater = span.filter((p) => inRiver(TOWN, p));
      expect(overWater.length).toBeGreaterThan(5);
      for (const p of overWater) {
        expect(relief.ground(p)).toBeLessThan(WATER_LEVEL);
        expect(relief.walk(p)).toBe(relief.walk(deck));
      }
      for (const side of ["E", "W"] as const) {
        const ramp = (d: number) => relief.walk(sidePoint(deck, side, d));
        expect(ramp(-1)).toBeCloseTo(relief.walk(deck));
        expect(ramp(1)).toBeGreaterThan(ramp(5));
        expect(ramp(5)).toBeGreaterThan(ramp(9));
        for (let d = 0; d <= 10; d += 0.25) {
          expect(Math.abs(ramp(d) - ramp(d - 0.25))).toBeLessThan(0.05);
        }
      }
    },
  );

  it("limits the grade along each road and path", () => {
    for (const b of [...TOWN.paths, ...TOWN.streets.map((s) => s.box)]) {
      let max = 0;
      for (let d = 0.25; d <= 2 * b.hu; d += 0.25) {
        const a = sidePoint(b, "W", -d);
        const next = sidePoint(b, "W", 0.25 - d);
        max = Math.max(max, 4 * Math.abs(relief.walk(a) - relief.walk(next)));
      }
      expect(max).toBeLessThan(0.2);
    }
  });
});
