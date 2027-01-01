import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Box } from "../logic/geometry";
import type { LandmarkKind } from "../logic/townMap";

const cream = 0xfff3d6;
const slate = 0x555476;
const brick = 0xe47460;
const gold = 0xffc34e;
const glass = 0x5396b8;
const paint = new T.MeshToonMaterial({ vertexColors: true });
const ink = new T.MeshBasicMaterial({ color: 0x493653, side: T.BackSide });

// Use local coordinates. Combine the parts into one draw call per material.
class Model {
  parts: T.BufferGeometry[] = [];
  edges: T.BufferGeometry[] = [];

  put(
    g: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    edge = false,
  ) {
    if (edge) {
      this.edges.push(g.clone().scale(1.025, 1.025, 1.025).translate(x, y, z));
    }
    const colors = new T.BufferAttribute(
      new Float32Array(g.attributes.position!.count * 3),
      3,
    );
    const c = new T.Color(color);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, c.r, c.g, c.b);
    g.setAttribute("color", colors);
    this.parts.push(g.translate(x, y, z));
  }

  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    edge = false,
  ) {
    this.put(new T.BoxGeometry(w, h, d), c, x, y, z, edge);
  }

  roof(
    c: number,
    x: number,
    base: number,
    z: number,
    w: number,
    h: number,
    d: number,
    turn = 0,
  ) {
    const g = new T.CylinderGeometry(1, 1, w, 3)
      .rotateZ(Math.PI / 2)
      .rotateX(-Math.PI / 2)
      .scale(1, h / 1.5, d / Math.sqrt(3));
    this.put(g.rotateY(turn), c, x, base + h / 3, z, true);
  }

  mesh(b: Box, name: string) {
    const mesh = new T.Mesh(mergeGeometries(this.parts), paint);
    mesh.add(new T.Mesh(mergeGeometries(this.edges), ink));
    mesh.name = name;
    mesh.rotation.y = -b.a;
    mesh.position.set(b.x, 0, b.z);
    return mesh;
  }
}

function church(m: Model, { hu, hv }: Box) {
  const nave = hu * 2 - 5;
  m.box(cream, 0, 0.35, 0, hu * 2 + 0.08, 0.7, hv * 2 + 0.16);
  m.box(brick, -2.5, 3.5, 0, nave, 7, hv * 2, true);
  m.box(cream, -2.5, 6.7, 0, nave + 0.2, 0.32, hv * 2 + 0.2);
  m.roof(slate, -2.5, 7, 0, nave + 0.6, 5, hv * 2 + 0.8);
  m.box(brick, hu - 3.6, 2.8, 0, 3, 5.6, 5);
  m.roof(slate, hu - 3.6, 5.6, 0, 3.4, 3, 5.6);
  m.put(
    new T.CylinderGeometry(2.5, 2.5, 5.6, 8),
    brick,
    hu - 2.5,
    2.8,
    0,
    true,
  );
  m.put(new T.ConeGeometry(2.9, 3, 8), slate, hu - 2.5, 7.1, 0, true);
  for (const side of [-1, 1]) {
    const z = hv * side;
    for (const x of [-7.3, -4.1, -0.9, 2.3]) {
      m.box(cream, x, 3.4, z, 1.55, 3.5, 0.2);
      m.roof(cream, x, 5.15, z, 0.22, 1, 1.55, Math.PI / 2);
      m.roof(glass, x, 5, z, 0.28, 0.86, 1.18, Math.PI / 2);
      m.box(glass, x, 3.5, z, 1.18, 3.15, 0.26);
      m.box(cream, x, 3.5, z, 0.12, 3.2, 0.3);
      m.box(cream, x, 3.6, z, 1.25, 0.13, 0.3);
    }
    for (const x of [-8.6, -5.7, -2.5, 0.7, 3.6]) {
      m.box(0xc75550, x, 2.8, z, 0.58, 5.6, 0.68, true);
      m.box(cream, x, 5.6, z, 0.66, 0.24, 0.75);
    }
  }
  m.box(gold, -8.6, 12.4, 0, 0.18, 2.3, 0.18);
  m.box(gold, -8.6, 12.8, 0, 0.18, 0.2, 1.3);
}

function clock(m: Model, { hu }: Box) {
  m.box(0xfffdf5, 0, 5, 0, hu * 2, 10, hu * 2, true);
  const arch = new T.CylinderGeometry(0.88, 0.88, 0.12, 16);
  m.put(arch.rotateX(Math.PI / 2), cream, 0, 2.25, hu, true);
  for (const y of [3.5, 6.8, 10]) m.box(cream, 0, y, 0, 3.55, 0.38, 3.55, true);
  for (const side of [-1, 1]) {
    for (const [r, offset, c] of [
      [1.16, 0, gold],
      [0.96, 0.1, cream],
    ] as const) {
      const face = new T.CylinderGeometry(r, r, 0.2, 16);
      m.put(face.clone().rotateX(Math.PI / 2), c, 0, 5.2, side * (hu + offset));
      m.put(face.rotateZ(Math.PI / 2), c, side * (hu + offset), 5.2, 0);
    }
    m.box(slate, 0, 5.55, side * 1.72, 0.14, 0.8, 0.1);
    m.box(slate, 0.26, 5.2, side * 1.72, 0.65, 0.14, 0.1);
    m.box(slate, side * 1.72, 5.55, 0, 0.1, 0.8, 0.14);
    m.box(slate, side * 1.72, 5.2, 0.26, 0.1, 0.14, 0.65);
    m.box(slate, 0, 8.4, side * hu, 1.2, 1.9, 0.1);
    m.box(slate, side * hu, 8.4, 0, 0.1, 1.9, 1.2);
  }
  m.put(new T.SphereGeometry(1.85, 10, 6), slate, 0, 11.35, 0, true);
  m.put(new T.ConeGeometry(1.4, 3, 10), slate, 0, 14, 0, true);
  m.put(new T.SphereGeometry(0.32, 8, 5), gold, 0, 15.6, 0);
}

function windows(m: Model, x: number, y: number, z: number) {
  m.box(cream, x, y, 0, 1.42, 1.7, 2 * z + 0.16);
  m.box(glass, x, y, 0, 1.08, 1.36, 2 * z + 0.2);
  m.box(cream, x, y + 0.18, 0, 1.1, 0.1, 2 * z + 0.24);
  m.box(cream, x, y - 0.87, 0, 1.64, 0.18, 2 * z + 0.4);
}

function castle(m: Model, { hu, hv }: Box) {
  m.box(brick, 0, 4, 0, hu * 2, 8, hv * 2, true);
  m.box(cream, 0, 7.85, 0, 20.4, 0.36, 11.4);
  m.roof(0xf45843, 0, 8, 0, 20.7, 4, 11.8);
  m.box(cream, 0, 1.5, 0, 3, 3, 11.1);
  for (const x of [-8, -5, -2.5, 2.5, 5, 8]) {
    for (const y of [1.7, 4.15, 6.6]) windows(m, x, y, hv);
    m.box(cream, x, 9, 0, 1.5, 1.5, 9);
    m.box(slate, x, 9.15, 0, 0.85, 1, 9.1);
    m.roof(brick, x, 9.75, 0, 9.5, 1, 1.8, Math.PI / 2);
  }
}

function turret(m: Model, { hu }: Box) {
  m.put(new T.CylinderGeometry(hu, hu, 12, 12), brick, 0, 6, 0, true);
  for (const y of [8, 11.8]) {
    m.put(new T.CylinderGeometry(hu + 0.22, hu, 0.5, 12), cream, 0, y, 0, true);
  }
  m.put(new T.ConeGeometry(hu + 0.55, 5, 12), slate, 0, 14.5, 0, true);
  m.box(gold, 0, 17.6, 0, 0.12, 2.6, 0.12);
  m.box(0xff5781, 0.97, 18.3, 0, 1.9, 1.1, 0.1, true);
}

function hall(m: Model, { hu, hv }: Box) {
  m.box(0x78ddeb, 0, 1.85, 0, hu * 2, 3.7, hv * 2, true);
  for (let x = 1.5 - hu; x < hu; x += 3)
    m.box(cream, x, 1.8, 0, 0.22, 3.6, hv * 2 + 0.3);
  m.box(0xff9645, 0, 3.7, 0, hu * 2 + 0.5, 0.74, hv * 2 + 0.5, true);
  const curve = new T.CylinderGeometry(
    hv + 0.4,
    hv + 0.4,
    hu * 2 + 1,
    16,
  ).rotateZ(Math.PI / 2);
  m.put(curve.scale(1, 0.26, 1), 0xfffdf5, 0, 4, 0, true);
  const skylight = new T.ConeGeometry(7, 3.5, 4).rotateY(Math.PI / 4);
  m.put(skylight, 0x8addf8, 0, 7, 0, true);
}

function slide(m: Model) {
  for (const side of [-1, 1]) {
    const x = side * 1.42;
    const path = new T.CatmullRomCurve3([
      new T.Vector3(x, 5.5, 1),
      new T.Vector3(x * 1.4, 4, -1),
      new T.Vector3(x * 0.5, 2.5, -0.35),
      new T.Vector3(x, 0.78, 1.2),
    ]);
    m.box(cream, x, 2.8, 1, 0.32, 5.4, 0.32);
    m.put(
      new T.TubeGeometry(path, 20, 0.52, 8),
      side > 0 ? gold : 0x43cf8a,
      0,
      0,
      0,
      true,
    );
  }
}

function pool(m: Model, { hu, hv }: Box) {
  m.box(cream, 0, 0.22, 0, hu * 2, 0.44, hv * 2, true);
  const water =
    hu === hv
      ? new T.CylinderGeometry(hu - 0.3, hu - 0.3, 0.1, 16)
      : new T.BoxGeometry(hu * 2 - 0.8, 0.1, hv * 2 - 0.8);
  m.put(water, 0x37d5ee, 0, 0.45, 0);
  for (const x of [-hu / 2, hu / 2]) {
    for (let i = 0; i < 4; i++) {
      const puff = new T.SphereGeometry(0.24 + 0.08 * i, 7, 5);
      m.put(puff, 0xf5fdff, x + Math.sin(i) * 0.3, 1 + i * 0.65, -hv / 2);
    }
  }
}

function garden(m: Model, { hu }: Box) {
  m.box(cream, 0, 0.27, 0, hu * 2, 0.5, hu * 2, true);
  m.box(0x84c764, 0, 0.55, 0, 3.74, 0.3, 3.74);
  m.put(new T.CylinderGeometry(0.23, 0.36, 3, 7), 0xb5745d, 0, 2, 0);
  for (const x of [-1, 0, 1]) {
    const crown = new T.SphereGeometry(1.45, 8, 6).scale(1, 1.23, 1);
    m.put(crown, x ? 0x76ca87 : 0xb1dd6b, x, x ? 3.9 : 5, x / 2, true);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const c = [0xff79a5, gold, cream][i % 3]!;
    m.put(
      new T.SphereGeometry(0.28, 6, 4),
      c,
      1.55 * Math.cos(a),
      0.85,
      1.55 * Math.sin(a),
    );
  }
}

function townhall(m: Model, { hu, hv }: Box) {
  m.box(cream, 0, 2.5, 0, hu * 2, 5, hv * 2, true);
  m.roof(brick, 0, 5, 0, hu * 2 + 0.6, 3, hv * 2 + 0.6);
  for (const x of [-5, -2.5, 2.5, 5]) windows(m, x, 3.4, hv);
}

function bridge(m: Model, { hu, hv }: Box) {
  for (let x = -hu + 0.25; x < hu; x += 0.5) {
    m.box(0xd39a71, x, 0.1, 0, 0.47, 0.2, hv * 2, true);
  }
}

const builders = {
  church,
  clock,
  castle,
  turret,
  hall,
  slide,
  pool,
  garden,
  townhall,
  bridge,
};
export const landmarks: Record<LandmarkKind, (keyof typeof builders)[]> = {
  church: ["church"],
  tower: ["clock"],
  castle: ["castle", "turret"],
  thermal: ["hall"],
  townhall: ["townhall"],
};

export function model(b: Box, name: keyof typeof builders) {
  const m = new Model();
  builders[name](m, b);
  return m.mesh(b, name);
}

export function house(b: Box, i: number, name: string) {
  const m = new Model();
  const h = 5.5 + (i % 3) * 0.35;
  const wall = [0xffaac1, 0x94dfe4, 0xffcf88, 0xd4b6ee, 0x98e0b8][i % 5]!;
  const roof = [0xc25865, 0x685a89, 0xe97558][i % 3]!;
  const width = b.hu * 2;
  const depth = b.hv * 2;
  m.box(wall, 0, h / 2, 0, width, h, depth, true);
  m.box(cream, 0, h - 0.1, 0, width + 0.18, 0.3, depth + 0.18);
  m.roof(roof, 0, h, 0, width + 0.5, 2.7, depth + 0.7);
  m.box(brick, 2.2, h + 2, -1.3, 0.75, 2.4, 0.75, true);
  m.box(cream, 2.2, h + 3.2, -1.3, 1, 0.35, 1);
  for (const x of [-2.14, 2.14]) {
    windows(m, x, 1.65, b.hv);
    windows(m, x, h - 1.65, b.hv);
  }
  return m.mesh(b, name);
}
