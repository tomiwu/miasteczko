import { describe, expect, it } from "vitest";
import {
  boxContains,
  boxesOverlap,
  distance,
  sideNormal,
  sidePoint,
  toLocal,
  type Box,
} from "./geometry";

const flat: Box = { x: 10, z: 20, hu: 4, hv: 2, a: 0 };
// The same size, turned a quarter turn.
const turned: Box = { ...flat, a: Math.PI / 2 };

describe("geometry", () => {
  it("measures distance", () => {
    expect(distance({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(5);
  });

  it("converts a point to box coordinates", () => {
    expect(toLocal(flat, { x: 13, z: 21 })).toEqual({ u: 3, v: 1 });
    const local = toLocal(turned, { x: 13, z: 21 });
    expect(local.u).toBeCloseTo(1);
    expect(local.v).toBeCloseTo(-3);
  });

  it("checks a point against a box with a margin", () => {
    expect(boxContains(flat, { x: 14, z: 22 })).toBe(true);
    expect(boxContains(flat, { x: 14.1, z: 22 })).toBe(false);
    expect(boxContains(flat, { x: 14.1, z: 22 }, 0.2)).toBe(true);
    expect(boxContains(flat, { x: 13.7, z: 21.5 }, -0.2)).toBe(true);
    expect(boxContains(flat, { x: 14, z: 22 }, -0.2)).toBe(false);
    expect(boxContains(turned, { x: 11.9, z: 23.9 })).toBe(true);
    expect(boxContains(turned, { x: 14, z: 22 })).toBe(false);
  });

  it("finds overlapping boxes", () => {
    const near: Box = { x: 17, z: 20, hu: 4, hv: 2, a: 0 };
    expect(boxesOverlap(flat, near)).toBe(true);
    const touching: Box = { x: 18, z: 20, hu: 4, hv: 2, a: 0 };
    expect(boxesOverlap(flat, touching)).toBe(false);
    expect(boxesOverlap(flat, touching, 0.5)).toBe(true);
    const far: Box = { x: 40, z: 20, hu: 4, hv: 2, a: 0.3 };
    expect(boxesOverlap(flat, far)).toBe(false);
    // Two thin boxes make a cross. Their corners do not touch.
    expect(boxesOverlap(flat, turned)).toBe(true);
    const diagonal: Box = { x: 18, z: 26, hu: 3, hv: 0.5, a: Math.PI / 4 };
    expect(boxesOverlap(flat, diagonal)).toBe(false);
  });

  it("gives side normals and door points outside each side", () => {
    expect(sideNormal(flat, "E")).toEqual({ x: 1, z: 0 });
    expect(sideNormal(flat, "W")).toEqual({ x: -1, z: -0 });
    expect(sideNormal(flat, "N").z).toBe(-1);
    expect(sideNormal(flat, "S").z).toBe(1);
    expect(sidePoint(flat, "E", 1)).toEqual({ x: 15, z: 20 });
    const south = sidePoint(flat, "S", 0.5);
    expect(south.x).toBeCloseTo(10);
    expect(south.z).toBeCloseTo(22.5);
    const west = sidePoint(turned, "W", 1);
    expect(west.x).toBeCloseTo(10);
    expect(west.z).toBeCloseTo(15);
  });
});
