import * as THREE from "three";
import type { Box, Point } from "../logic/geometry";
import type { Relief } from "../logic/heights";
import { solidBoxes, type TownMap } from "../logic/townMap";

// Paint the fixed details once. They follow every triangle without extra layers.
const SIZE = 2048;
const SPAN = 256;
const scale = SIZE / SPAN;
const centreZ = 68;
type Brush = OffscreenCanvasRenderingContext2D;

function place(ctx: Brush, b: Box) {
  ctx.setTransform(
    scale,
    0,
    0,
    scale,
    SIZE / 2 + scale * b.x,
    SIZE / 2 + scale * (b.z - centreZ),
  );
  ctx.rotate(b.a);
}

function paving(ctx: Brush, square: Box) {
  const colors = ["#ffdbb2", "#ffe3bf", "#ffd7ae", "#ffe7cc"];
  place(ctx, square);
  ctx.scale(square.hu / 15, square.hv / 17.5);
  for (let i = 0; i < 700; i++) {
    const x = (i % 20) - 9.5;
    const z = Math.floor(i / 20) - 17;
    const border = Math.abs(x) === 8.5 || Math.abs(z) === 16;
    ctx.fillStyle = border
      ? "#e79977"
      : colors[(i * 7 + Math.floor(i / 13)) % 4]!;
    ctx.fillRect(1.5 * x - 0.72, z - 0.46, 1.44, 0.92);
  }
}

function shadows(ctx: Brush, map: TownMap, trees: Point[]) {
  const shade = ctx.createRadialGradient(0, 0, 0.55, 0, 0, 1);
  shade.addColorStop(0, "#49365455");
  shade.addColorStop(1, "#49365400");
  ctx.fillStyle = shade;
  const boxes = [
    ...trees.map((p) => ({ ...p, hu: 3.7, hv: 3.7, a: 0 })),
    ...solidBoxes({ ...map, trees: [] }),
  ];
  for (const b of boxes) {
    place(ctx, { ...b, x: b.x + b.hu * 0.35, z: b.z - b.hv * 0.46 });
    ctx.scale(b.hu * 1.35 + 0.65, b.hv * 1.35 + 0.65);
    ctx.fillRect(-1, -1, 2, 2);
  }
}

function paintGround(ctx: Brush, map: TownMap, trees: Point[]) {
  ctx.fillStyle = "#9dd67c";
  ctx.fillRect(0, 0, SIZE, SIZE);
  const fill = (b: Box, color: string) => {
    place(ctx, b);
    ctx.fillStyle = color;
    ctx.fillRect(-b.hu, -b.hv, 2 * b.hu, 2 * b.hv);
  };
  fill(map.park, "#85c87a");
  fill(map.protectedAreas.find((a) => a.id === "thermal-park")!.box, "#ffdfb4");
  fill(map.beach, "#f7e3a8");
  for (const path of map.paths) fill(path, "#f6dfb6");
  for (const { box } of map.streets) fill(box, "#f6ecd8");
  fill(map.square, "#e7b996");
  paving(ctx, map.square);
  shadows(ctx, map, trees);
  ctx.lineWidth = 0.14;
  ctx.strokeStyle = "#ffffff80";
  for (const { box } of map.parcels) {
    place(ctx, box);
    ctx.strokeRect(
      -box.hu - 0.07,
      -box.hv - 0.07,
      2 * box.hu + 0.14,
      2 * box.hv + 0.14,
    );
  }
}

function groundMaterial(map: TownMap, trees: Point[]) {
  const material = new THREE.MeshToonMaterial({ vertexColors: true });
  // The headless scene for ray tests has no canvas.
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(SIZE, SIZE);
    paintGround(canvas.getContext("2d")!, map, trees);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    material.map = texture;
  }
  return material;
}

export function groundMesh(map: TownMap, relief: Relief, trees: Point[]) {
  const geometry = new THREE.BufferGeometry();
  const pos = new THREE.Float32BufferAttribute(relief.positions, 3);
  geometry.setAttribute("position", pos);
  geometry.setIndex(relief.indices);
  geometry.computeVertexNormals();
  const uv = [];
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    uv.push(0.5 + pos.getX(i) / SPAN, 0.5 - (pos.getZ(i) - centreZ) / SPAN);
    // Cool colors in the valley and warm colors on the hills.
    const y = pos.getY(i);
    const light = 1 + 0.32 * geometry.attributes.normal!.getZ(i);
    colors.push(light + y * 0.18, light + y * 0.08, light - y * 0.12);
  }
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, groundMaterial(map, trees));
  mesh.renderOrder = 1;
  return mesh;
}
