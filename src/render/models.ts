import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Box } from "../logic/geometry";
import { DECK_HEIGHT, PLANK_HEIGHT } from "../logic/heights";
import type { Crossing, LandmarkKind } from "../logic/townMap";

const cream = 0xfff3d6;
const slate = 0x555476;
const brick = 0xdc7453;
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
    for (let i = 0; i < colors.count; i++) {
      const light = 1 + 0.12 * Math.max(-3, g.attributes.position!.getY(i));
      colors.setXYZ(i, c.r * light, c.g * light, c.b * light);
    }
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
    if (this.edges.length) {
      mesh.add(new T.Mesh(mergeGeometries(this.edges), ink));
    }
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
    for (const x of [-6.7, -3.9, -1.1, 1.7]) {
      m.box(cream, x, 3.4, z, 1.55, 3.5, 0.2);
      m.roof(cream, x, 5.15, z, 0.22, 1, 1.55, Math.PI / 2);
      m.roof(glass, x, 5, z, 0.28, 0.86, 1.18, Math.PI / 2);
      m.box(glass, x, 3.5, z, 1.18, 3.15, 0.26);
      m.box(cream, x, 3.5, z, 0.12, 3.2, 0.3);
      m.box(cream, x, 3.6, z, 1.25, 0.13, 0.3);
    }
    for (const x of [-7.7, -5.3, -2.5, 0.3, 2.7]) {
      m.box(0xc75550, x, 2.8, z, 0.58, 5.6, 0.68, true);
      m.box(cream, x, 5.6, z, 0.66, 0.24, 0.75);
    }
  }
  m.box(gold, -7.7, 12.4, 0, 0.18, 2.3, 0.18);
  m.box(gold, -7.7, 12.8, 0, 0.18, 0.2, 1.3);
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
    m.box(slate, 0, 5.55, side * 1.79, 0.14, 0.8, 0.1);
    m.box(slate, 0.26, 5.2, side * 1.79, 0.65, 0.14, 0.1);
    m.box(slate, side * 1.79, 5.55, 0, 0.1, 0.8, 0.14);
    m.box(slate, side * 1.79, 5.2, 0.26, 0.1, 0.14, 0.65);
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

function castle(m: Model, b: Box) {
  const { hv } = b;
  m.box(cream, 0, 1.5, 0, 3, 3, 2 * hv + 0.12);
  const arch = new T.CylinderGeometry(1.5, 1.5, 0.1, 16);
  const seal = new T.CylinderGeometry(0.52, 0.52, 0.32, 8);
  m.put(arch.rotateX(Math.PI / 2), cream, 0, 2.68, hv);
  m.put(seal.rotateX(Math.PI / 2), gold, 0, 3.32, hv);
  wing(m, b);
}

function wing(m: Model, { hu, hv }: Box) {
  m.box(brick, 0, 4.75, 0, hu * 2, 9.5, hv * 2, true);
  for (const y of [6.2, 9.35])
    m.box(cream, 0, y, 0, 2 * hu + 0.26, 0.28, 2 * hv + 0.26);
  m.roof(0xe94334, 0, 9.5, 0, 2 * hu + 0.6, 4, 2 * hv + 0.7);
  for (const x of hu < 4 ? [-2.35, 0, 2.35] : [-4.7, -2.35, 2.35, 4.7]) {
    for (const y of [1.9, 4.65, 7.8]) windows(m, x, y, hv);
    m.box(cream, x, 10.5, 0, 1.5, 1.5, 1.6 * hv);
    m.box(slate, x, 10.65, 0, 0.85, 1, 1.6 * hv + 0.1);
    m.roof(0xb63c38, x, 11.25, 0, 1.6 * hv + 0.4, 1, 1.8, Math.PI / 2);
  }
}

function turret(m: Model, { hu }: Box) {
  m.put(new T.CylinderGeometry(hu, hu, 15, 12), brick, 0, 7.5, 0, true);
  for (const y of [9.4, 12, 14.8]) {
    m.put(new T.CylinderGeometry(hu + 0.22, hu, 0.5, 12), cream, 0, y, 0, true);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 6;
    const window = new T.BoxGeometry(0.65, 1.32, hu * 2 + 0.14);
    m.put(window.rotateY(a), slate, 0, 13.4, 0);
  }
  m.put(new T.ConeGeometry(hu + 0.55, 6, 12), slate, 0, 18, 0, true);
  m.box(gold, 0, 21.6, 0, 0.12, 2.6, 0.12);
  m.box(0xff5781, 1.47, 22.1, 0, 2.9, 1.5, 0.1, true);
}

function hall(m: Model, { hu, hv }: Box) {
  m.box(0x54c9e9, 0, 1.85, 0, hu * 2, 3.7, hv * 2, true);
  m.box(cream, 0, 2.7, 0, hu * 2 + 0.2, 0.15, hv * 2 + 0.2);
  for (const z of [-2.8, -1.2, 1.2, 2.8])
    m.box(cream, 0, 2.55, z, 2 * hu + 0.22, 5.1, 0.14);
  for (let x = 1.5 - hu; x < hu; x += 3)
    m.box(cream, x, 1.8, 0, 0.22, 3.6, hv * 2 + 0.3);
  m.box(0xff9645, 0, 3.7, 0, hu * 2 + 0.5, 0.74, hv * 2 + 0.5, true);
  const curve = new T.CylinderGeometry(
    hv + 0.4,
    hv + 0.4,
    hu * 2 + 0.16,
    10,
    1,
    false,
    0,
    Math.PI,
  ).rotateZ(Math.PI / 2);
  m.put(curve.scale(1, 0.58, 1), 0x78daf7, 0, 4, 0, true);
  const rib = new T.TorusGeometry(hv + 0.42, 0.12, 4, 10, Math.PI)
    .rotateY(Math.PI / 2)
    .scale(1, 0.58, 1);
  for (let x = -hu; x <= hu; x += 2) m.put(rib.clone(), cream, x, 4, 0);
  const skylight = new T.ConeGeometry(4, 3, 4).rotateY(Math.PI / 4);
  m.put(skylight, 0x8addf8, 0, 7, 0, true);
}

function slide(m: Model) {
  for (const side of [-1, 1]) {
    const x = side * 2.54;
    const path = new T.CatmullRomCurve3(
      Array.from({ length: 16 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return new T.Vector3(
          x + side * 1.75 * Math.sin(a),
          8 - i * 0.48,
          2.9 * Math.cos(a),
        );
      }),
    );
    m.box(cream, x, 4, 2.9, 0.32, 8, 0.32);
    m.box(cream, x, 2.8, -2.9, 0.32, 5.4, 0.32);
    m.put(
      new T.TubeGeometry(path, 30, 0.68, 7),
      side > 0 ? gold : 0x21c98f,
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
  m.put(water, 0x21bdef, 0, 0.45, 0);
  for (const x of [-hu / 2, hu / 2]) {
    for (let i = 0; i < 4; i++) {
      const puff = new T.SphereGeometry(0.28 + 0.14 * i, 6, 4);
      m.put(puff, 0xf5fdff, x + Math.sin(i) * 0.4, 1 + i * 0.76, -hv / 2);
    }
  }
}

function garden(m: Model, { hu }: Box) {
  m.box(cream, 0, 0.27, 0, hu * 2, 0.5, hu * 2, true);
  m.box(0x68b85b, 0, 0.55, 0, 2.35, 0.3, 2.35);
  m.put(new T.CylinderGeometry(0.23, 0.36, 3, 7), 0xb5745d, 0, 2, 0);
  for (const x of [-1, 0, 1]) {
    const crown = new T.SphereGeometry(1.05, 6, 4).scale(1, 1.23, 1);
    m.put(crown, x ? 0x76ca87 : 0xb1dd6b, x * 0.76, x ? 3.9 : 5, x / 2, true);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const c = [0xff79a5, gold, cream][i % 3]!;
    m.put(new T.SphereGeometry(0.24, 5, 3), c, Math.cos(a), 0.85, Math.sin(a));
  }
}

function townhall(m: Model, { hu, hv }: Box) {
  m.box(cream, 0, 2.5, 0, hu * 2, 5, hv * 2, true);
  m.roof(brick, 0, 5, 0, hu * 2 + 0.6, 3, hv * 2 + 0.6);
  for (const x of [-3, -1, 1, 3]) windows(m, x, 3.6, hv);
}

function lamp(m: Model) {
  m.put(new T.CylinderGeometry(0.1, 0.19, 3.2, 6), slate, 0, 1.6, 0, true);
  m.put(new T.CylinderGeometry(0.4, 0.26, 0.78, 6), 0xffe695, 0, 3.55, 0, true);
  m.put(new T.ConeGeometry(0.56, 0.52, 6), slate, 0, 4.16, 0, true);
  m.put(new T.SphereGeometry(0.12, 6, 3), gold, 0, 4.44, 0);
}

function parasol(m: Model) {
  m.box(cream, 0, 1.5, 0, 0.15, 3, 0.15, true);
  const angle = Math.PI / 4;
  for (let i = 0; i < 8; i++) {
    const slice = new T.ConeGeometry(2.2, 1, 1, 1, false, i * angle, angle);
    m.put(slice, i % 2 ? cream : 0xff656c, 0, 3.3, 0);
  }
}

function bench(m: Model) {
  for (const x of [-1, 1]) m.box(slate, x, 0.32, 0, 0.18, 0.64, 0.8, true);
  m.box(0xcb8152, 0, 0.65, 0, 2.6, 0.17, 0.86, true);
  for (const y of [0.89, 1.2])
    m.box(0xe5985f, 0, y, -0.36, 2.6, 0.26, 0.15, true);
}

function fountain(m: Model) {
  m.put(new T.CylinderGeometry(0.26, 0.48, 2.8, 10), cream, 0, 1.4, 0, true);
  for (const [y, r] of [
    [0.52, 1.85],
    [1.74, 1],
    [2.8, 0.56],
  ] as const) {
    const bowl = new T.CylinderGeometry(r, r * 0.74, 0.46, 14);
    const water = new T.CylinderGeometry(r - 0.1, r - 0.1, 0.09, 14);
    m.put(bowl, cream, 0, y - 0.23, 0, true);
    m.put(water, 0x41c6fa, 0, y, 0);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const arc = new T.TorusGeometry(0.7, 0.065, 4, 8, Math.PI)
      .translate(0.7, 1.74, 0)
      .rotateY(a);
    m.put(arc, 0x8eeaff, 0, 0, 0);
    m.box(
      0x75ddff,
      1.4 * Math.cos(a),
      1.14,
      -1.4 * Math.sin(a),
      0.1,
      1.26,
      0.1,
    );
  }
  m.put(new T.SphereGeometry(0.27, 8, 5), gold, 0, 3.1, 0);
}

function bridge(m: Model, { hu, hv }: Box) {
  for (let x = -hu + 0.25; x < hu; x += 0.5) {
    m.box(0xd39a71, x, PLANK_HEIGHT / 2, 0, 0.47, PLANK_HEIGHT, hv * 2, true);
  }
}

// Thin strips show the planks on the footbridge and the lane marks on the road.
export function riverBridge({ deck, id }: Crossing) {
  const m = new Model();
  const { hu, hv } = deck;
  const style =
    id === "pedestrian"
      ? {
          top: 0xdca879,
          trim: 0x985953,
          rail: 0xffcb87,
          stripe: 0xb57d60,
          width: 0.035,
          depth: 2 * hv,
          step: 0.72,
        }
      : {
          top: 0xbdb6c9,
          trim: 0x857b99,
          rail: cream,
          stripe: cream,
          width: 1.8,
          depth: 0.12,
          step: 4,
        };
  m.box(style.top, 0, -0.12, 0, 2 * hu, 0.24, 2 * hv);
  for (let u = style.step / 2 - hu; u < hu; u += style.step) {
    const strip = new T.PlaneGeometry(style.width, style.depth);
    m.put(strip.rotateX(-Math.PI / 2), style.stripe, u, 0.004, 0);
  }
  for (const side of [-1, 1]) {
    const z = side * (hv - 0.08);
    m.box(style.trim, 0, 0.035, z, 2 * hu, 0.12, 0.16);
    m.box(style.rail, 0, 0.72, z, 2 * hu, 0.12, 0.16);
    const count = Math.ceil(hu / 3);
    for (let i = 0; i <= count; i++) {
      const u = ((2 * i) / count - 1) * (hu - 0.12);
      m.box(style.trim, u, -0.22, z, 0.19, 2.1, 0.19);
    }
  }
  const mesh = m.mesh(deck, id);
  mesh.position.y = DECK_HEIGHT;
  return mesh;
}

const builders = {
  church,
  clock,
  castle,
  wing,
  lamp,
  parasol,
  bench,
  fountain,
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
  castle: ["castle", "turret", "wing"],
  thermal: ["hall"],
  townhall: ["townhall"],
};

export function model(b: Box, name: keyof typeof builders) {
  const m = new Model();
  builders[name](m, b);
  const mesh = m.mesh(b, name);
  if (name === "clock") mesh.scale.y = 0.88;
  return mesh;
}

// One panel replaces five layers on each window. The other faces use the white corner.
function windowPaint() {
  const pixels = new Uint8Array(32 * 48 * 4).fill(255);
  const fill = (x: number, y: number, w: number, h: number, c: number) => {
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) {
        pixels.set([c >> 16, (c >> 8) & 255, c & 255], (32 * row + col) * 4);
      }
    }
  };
  fill(0, 0, 32, 48, cream);
  for (const x of [4, 17]) {
    fill(x, 5, 11, 21, glass);
    fill(x, 29, 11, 15, glass);
  }
  pixels.fill(255, 0, 4);
  const texture = new T.DataTexture(pixels, 32, 48);
  texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = true;
  return new T.MeshToonMaterial({ map: texture, vertexColors: true });
}
const housePaint = windowPaint();

function houseWindows(m: Model, b: Box, h: number) {
  m.parts.forEach((part) => part.attributes.uv!.array.fill(0));
  for (const side of [-1, 1]) {
    for (const x of [-b.hu * 0.64, b.hu * 0.64]) {
      for (const y of [1.5, h - 1.35]) {
        const face = new T.PlaneGeometry(0.94, 1.4).rotateY(
          side < 0 ? Math.PI : 0,
        );
        m.put(face, 0xffffff, x, y, side * (b.hv + 0.055));
      }
    }
  }
}

export function house(b: Box, i: number, name: string) {
  const m = new Model();
  const h = 4.9 + (i % 3) * 0.4;
  const wall = [0xffaac1, 0x94dfe4, 0xffcf88, 0xd4b6ee, 0x98e0b8][i % 5]!;
  const roof = [0xce5960, 0x8267a1, 0xec7750, 0x498a88][i % 4]!;
  const width = b.hu * 2;
  const depth = b.hv * 2;
  m.box(wall, 0, h / 2, 0, width, h, depth, true);
  m.box(cream, 0, h - 0.1, 0, width + 0.18, 0.3, depth + 0.18);
  m.roof(roof, 0, h, 0, width + 0.34, 2, depth + 0.55);
  m.box(brick, 1.1, h + 1.46, -0.7, 0.55, 1.86, 0.55);
  m.box(cream, 1.1, h + 2.4, -0.7, 0.72, 0.22, 0.72);
  if (name === "market") {
    m.put(new T.PlaneGeometry(1.48, 2.44), cream, 0, 1.22, b.hv + 0.08);
    m.put(new T.PlaneGeometry(1.22, 2.24), 0x815169, 0, 1.12, b.hv + 0.105);
    m.roof(roof, 0, 2.44, b.hv, 0.84, 0.62, 1.82, Math.PI / 2);
    m.put(new T.SphereGeometry(0.1, 4, 2), gold, 0.42, 1.1, b.hv + 0.12);
  }
  houseWindows(m, b, h);
  const mesh = m.mesh(b, name);
  mesh.material = housePaint;
  return mesh;
}

// Each digit is a list of bars on a grid of 3 × 5 pixels.
// A bar is [left column, top row, columns, rows].
type Bar = readonly [number, number, number, number];
const TOP: Bar = [0, 0, 3, 1];
const MIDDLE: Bar = [0, 2, 3, 1];
const BOTTOM: Bar = [0, 4, 3, 1];
const RIGHT: Bar = [2, 0, 1, 5];
const UPPER_LEFT: Bar = [0, 0, 1, 3];
const DIGITS: readonly (readonly Bar[])[] = [
  [TOP, BOTTOM, RIGHT, [0, 0, 1, 5]],
  [BOTTOM, [1, 0, 1, 5], [0, 1, 1, 1]],
  [TOP, MIDDLE, BOTTOM, [2, 1, 1, 1], [0, 3, 1, 1]],
  [TOP, MIDDLE, BOTTOM, RIGHT],
  [UPPER_LEFT, MIDDLE, RIGHT],
  [TOP, MIDDLE, BOTTOM, [0, 1, 1, 1], [2, 3, 1, 1]],
  [TOP, MIDDLE, BOTTOM, [0, 0, 1, 5], [2, 3, 1, 1]],
  [TOP, RIGHT],
  [TOP, MIDDLE, BOTTOM, RIGHT, [0, 0, 1, 5]],
  [TOP, MIDDLE, BOTTOM, RIGHT, UPPER_LEFT],
];
const PIXEL = 0.14;
const BOARD_Y = 2.1;

// A small sign on a post. It shows a house icon, a coin and the price.
// It has no letters. The front of the sign looks along the box angle.
// The town has many signs, so each one uses few flat shapes.
export function parcelSign(box: Box, price: number, name: string) {
  const m = new Model();
  const rect = (
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
  ) => m.put(new T.PlaneGeometry(w, h), c, x, y, z);
  m.put(
    new T.CylinderGeometry(0.11, 0.11, 1.8, 3, 1, true),
    0x95614a,
    0,
    0.9,
    -0.12,
  );
  rect(cream, 0, BOARD_Y, 0, 2.7, 1.1);
  m.put(new T.PlaneGeometry(2.7, 1.1).rotateY(Math.PI), cream, 0, BOARD_Y, 0);
  rect(0xff8fb1, -0.95, BOARD_Y - 0.1, 0.03, 0.6, 0.42);
  // A half circle with two segments is a triangle.
  const roof = new T.CircleGeometry(0.42, 2, 0, Math.PI);
  m.put(roof, 0xce5960, -0.95, BOARD_Y + 0.1, 0.04);
  rect(0x895473, -0.95, BOARD_Y - 0.2, 0.04, 0.14, 0.22);
  m.put(new T.CircleGeometry(0.25, 6), gold, -0.3, BOARD_Y, 0.03);
  const digits = String(price).split("").map(Number);
  const left = 0.65 - (digits.length * 4 - 1) * (PIXEL / 2);
  digits.forEach((digit, d) => {
    for (const [col, row, cols, rows] of DIGITS[digit]!) {
      const x = left + (d * 4 + col + cols / 2) * PIXEL;
      const y = BOARD_Y + (2.5 - row - rows / 2) * PIXEL;
      rect(slate, x, y, 0.03, cols * PIXEL, rows * PIXEL);
    }
  });
  return m.mesh(box, name);
}
