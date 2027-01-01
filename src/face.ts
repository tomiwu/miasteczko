import * as THREE from "three";
import { disposeTree, outlined, part } from "./parts";

const HEAD_Y = 1.61;
const WIDTH = 0.46;
const HEIGHT = 0.45;
const INK = 0x352132;
const WHITE = 0xfffafc;

// Move the chin forward. Use the same curve for the face and its details.
function chin(v: number): number {
  return 0.16 * Math.min(v, 0) ** 2;
}

function head(): THREE.Mesh {
  const shape = new THREE.SphereGeometry(1, 16, 8);
  const points = shape.getAttribute("position");
  for (let i = 0; i < points.count; i++) {
    points.setZ(i, points.getZ(i) + chin(points.getY(i)) / WIDTH);
  }
  shape.computeVertexNormals();
  const mesh = part(shape, WHITE, [0, HEAD_Y, 0], [WIDTH, HEIGHT, WIDTH]);
  mesh.name = "head";
  mesh.userData["skin"] = true;
  return outlined(mesh, 1.017);
}

// Bend each layer over the head. A small gap keeps the layers separate.
function detail(
  name: string,
  shape: THREE.BufferGeometry,
  color: number,
  gap: number,
) {
  const points = shape.getAttribute("position");
  for (let i = 0; i < points.count; i++) {
    const u = points.getX(i) / WIDTH;
    const v = (points.getY(i) - HEAD_Y) / HEIGHT;
    points.setZ(i, WIDTH * Math.sqrt(1 - u * u - v * v) + chin(v) + gap);
  }
  const mesh = part(shape, color, [0, 0, 0]);
  mesh.name = name;
  return mesh;
}

type Pair = [number, number];

function oval(
  name: string,
  color: number,
  [x, y]: Pair,
  [rx, ry]: Pair,
  gap: number,
) {
  const shape = new THREE.CircleGeometry(1, rx < 0.05 ? 10 : 16);
  shape.scale(rx, ry, 1).translate(x, y, 0);
  return detail(name, shape, color, gap);
}

// A narrow band with tapered ends. A negative height gives a smile.
function arc(
  name: string,
  color: number,
  [x, y]: Pair,
  [width, height]: Pair,
  thickness: number,
) {
  const vertices = [];
  const indices = [];
  // Extend the outer corner of each upper lid.
  const steps = 10;
  const { wingIndex, gap } =
    name === "lash"
      ? { wingIndex: 5 + Math.sign(x) * 4, gap: 0.022 }
      : { wingIndex: -1, gap: 0.004 };
  for (let i = 0; i <= steps; i++) {
    const angle = (i * Math.PI) / steps;
    const rise = Math.sin(angle);
    const dx = Math.cos(angle);
    const line = y + rise * height;
    const edge = thickness * (0.2 + 0.8 * rise);
    const wing = i === wingIndex ? 0.026 : 0;
    vertices.push(
      x - dx * width,
      line,
      0,
      x - dx * (width + edge + wing),
      line + edge + wing * 0.5,
      0,
    );
  }
  for (let j = 0; j < 2 * steps; j += 2) {
    indices.push(j, j + 2, j + 1, j + 2, j + 3, j + 1);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return detail(name, shape, color, gap);
}

// The upper lid shades the iris. The lower edge reflects more light.
function iris(x: number, size: number) {
  const mesh = oval(
    "iris",
    0xffffff,
    [x, 1.47],
    [0.077 * size, 0.098 * size],
    0.014,
  );
  const points = mesh.geometry.getAttribute("position");
  const colors: number[] = [];
  for (let i = 0; i < points.count; i++) {
    const light = new THREE.Color(0x362544).lerp(
      new THREE.Color(0xe0a2d5),
      Math.max(0, (1.47 - points.getY(i)) / (0.1 * size)),
    );
    colors.push(light.r, light.g, light.b);
  }
  mesh.geometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(colors, 3),
  );
  mesh.material.vertexColors = true;
  return mesh;
}

function openEye(side: number, sparkle: boolean) {
  const x = side * 0.19;
  const size = sparkle ? 1.13 : 1;
  const pieces = [
    oval("eye", WHITE, [x, 1.47], [0.108 * size, 0.1 * size], 0.008),
    iris(x, size),
    oval("pupil", 0x281e36, [x, 1.487], [0.044 * size, 0.065 * size], 0.018),
    arc("lash", INK, [x, 1.47], [0.106 * size, 0.092 * size], 0.022),
    oval(
      "highlight",
      0xffffff,
      [x - 0.026, 1.514],
      [0.022 * size, 0.026 * size],
      0.024,
    ),
  ];
  if (sparkle) {
    pieces.push(
      oval("highlight", WHITE, [x + 0.034, 1.427], [0.015, 0.015], 0.024),
    );
  }
  return pieces;
}

export function setEyes(character: THREE.Group, id: string): void {
  const eyes = character.getObjectByName("eyes") as THREE.Group;
  if (eyes.userData["style"] === id) return;
  disposeTree(eyes);
  eyes.clear();
  eyes.userData["style"] = id;
  for (const side of [-1, 1]) {
    if (id === "happy") {
      eyes.add(arc("eye", INK, [side * 0.19, 1.435], [0.087, 0.057], 0.02));
    } else {
      eyes.add(...openEye(side, id === "sparkle"));
    }
  }
}

function cheek(side: number) {
  const blush = oval(
    "blush",
    0xff8397,
    [side * 0.257, 1.33],
    [0.063, 0.035],
    0.006,
  );
  // Fade the color from the center to the edge.
  const count = blush.geometry.getAttribute("position").count;
  const colors = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  colors.setXYZW(0, 1, 1, 1, 0.56);
  for (let i = 1; i < count; i++) colors.setXYZW(i, 1, 1, 1, 0);
  blush.geometry.setAttribute("color", colors);
  blush.material.vertexColors = true;
  blush.material.transparent = true;
  return blush;
}

export function buildFace(): THREE.Group {
  const face = new THREE.Group();
  const eyes = new THREE.Group();
  eyes.name = "eyes";
  const neck = part(
    new THREE.CylinderGeometry(0.09, 0.1, 0.2, 8),
    WHITE,
    [0, 1.15, 0],
  );
  neck.userData["skin"] = true;
  face.add(
    head(),
    neck,
    eyes,
    arc("smile", 0x64243b, [0, 1.315], [0.055, -0.018], 0.009),
  );
  for (const side of [-1, 1]) {
    const ear = part(
      new THREE.SphereGeometry(0.077, 7, 4),
      WHITE,
      [side * 0.431, 1.45, 0.035],
      [1, 1.27, 0.68],
    );
    ear.userData["skin"] = true;
    face.add(
      ear,
      cheek(side),
      arc("brow", 0x714346, [side * 0.19, 1.65], [0.081, 0.021], 0.014),
    );
  }
  return face;
}
