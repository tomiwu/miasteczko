// A point on the ground. X is east. Z is south.
export interface Point {
  readonly x: number;
  readonly z: number;
}

// A rotated rectangle on the ground. The u axis is (cos a, sin a).
// The v axis is (-sin a, cos a). hu and hv are half sizes.
export interface Box {
  readonly x: number;
  readonly z: number;
  readonly hu: number;
  readonly hv: number;
  readonly a: number;
}

export function distance(from: Point, to: Point): number {
  return Math.hypot(to.x - from.x, to.z - from.z);
}

export function strip(from: Point, to: Point, hv: number): Box {
  return {
    x: (from.x + to.x) / 2,
    z: (from.z + to.z) / 2,
    hu: distance(from, to) / 2,
    hv,
    a: Math.atan2(to.z - from.z, to.x - from.x),
  };
}

// Returns the point in box coordinates. u runs along the box. v runs across.
export function toLocal(box: Box, p: Point): { u: number; v: number } {
  const dx = p.x - box.x;
  const dz = p.z - box.z;
  const cos = Math.cos(box.a);
  const sin = Math.sin(box.a);
  return { u: dx * cos + dz * sin, v: -dx * sin + dz * cos };
}

// The margin grows the box on every side. A negative margin shrinks it.
export function boxContains(box: Box, p: Point, margin = 0): boolean {
  const { u, v } = toLocal(box, p);
  return Math.abs(u) <= box.hu + margin && Math.abs(v) <= box.hv + margin;
}

// Half the size of the box along a unit axis.
export function halfExtent(box: Box, axis: Point): number {
  const cos = Math.cos(box.a);
  const sin = Math.sin(box.a);
  return (
    box.hu * Math.abs(axis.x * cos + axis.z * sin) +
    box.hv * Math.abs(-axis.x * sin + axis.z * cos)
  );
}

// Separating axis test. The margin grows the first box.
export function boxesOverlap(a: Box, b: Box, margin = 0): boolean {
  const axes = [a, b].flatMap((box) => [
    { x: Math.cos(box.a), z: Math.sin(box.a) },
    { x: -Math.sin(box.a), z: Math.cos(box.a) },
  ]);
  return axes.every((axis) => {
    const gap =
      Math.abs((b.x - a.x) * axis.x + (b.z - a.z) * axis.z) -
      halfExtent(a, axis) -
      halfExtent(b, axis);
    return gap < margin;
  });
}

export type Side = "N" | "S" | "E" | "W";

// The outward normal of a side. N is the side away from the v axis.
// If the box is not rotated, N points north, E points east.
export function sideNormal(box: Box, side: Side): Point {
  const cos = Math.cos(box.a);
  const sin = Math.sin(box.a);
  const normals: Record<Side, Point> = {
    E: { x: cos, z: sin },
    W: { x: -cos, z: -sin },
    N: { x: sin, z: -cos },
    S: { x: -sin, z: cos },
  };
  return normals[side];
}

// Returns a point outside the middle of one side.
export function sidePoint(box: Box, side: Side, gap: number): Point {
  const normal = sideNormal(box, side);
  const reach = halfExtent(box, normal) + gap;
  return { x: box.x + normal.x * reach, z: box.z + normal.z * reach };
}
