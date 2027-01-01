import * as THREE from "three";
import { ball, disposeTree, part, type Vec3 } from "./parts";

const TIE_COLOR = 0xffffff;
const HEAD_Y = 1.58;

// A hair part changes its color with the hair color.
function hairPart(
  geometry: THREE.BufferGeometry,
  position: Vec3,
  scale: Vec3 = [1, 1, 1],
): THREE.Mesh {
  const mesh = part(geometry, 0xffffff, position, scale);
  mesh.userData["hair"] = true;
  return mesh;
}

function tie(position: Vec3): THREE.Mesh {
  return part(ball(0.07), TIE_COLOR, position);
}

// The cap covers the top of the head. Every style starts with it.
function buildCap(): THREE.Mesh[] {
  const cap = new THREE.SphereGeometry(
    0.54,
    12,
    9,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  return [
    hairPart(cap, [0, HEAD_Y + 0.05, 0], [1, 0.95, 1]),
    hairPart(ball(0.5), [0, 1.5, -0.13], [1, 1.1, 0.8]),
  ];
}

// Two short locks frame the face.
function sideLocks(length: number, y: number): THREE.Mesh[] {
  return [-1, 1].map((side) => {
    const lock = hairPart(new THREE.ConeGeometry(0.09, length, 5), [
      side * 0.46,
      y,
      0.06,
    ]);
    lock.rotation.x = Math.PI;
    return lock;
  });
}

function ponytail(): THREE.Object3D[] {
  const group = new THREE.Group();
  group.name = "ponytail";
  group.position.set(0, 2.05, -0.5);
  group.rotation.x = 0.25;
  group.add(tie([0, 0, 0]));
  const tail = hairPart(new THREE.ConeGeometry(0.22, 1.1, 6), [0, -0.55, 0]);
  tail.rotation.x = Math.PI;
  group.add(tail);
  return [...sideLocks(0.5, 1.42), group];
}

function bob(): THREE.Object3D[] {
  const sides = [-1, 1].map((side) =>
    hairPart(ball(0.3), [side * 0.42, 1.42, -0.02], [0.6, 1.1, 1.5]),
  );
  return [hairPart(ball(0.56), [0, 1.38, -0.12], [1, 0.95, 0.9]), ...sides];
}

// Round lumps along a path make a wave or a braid.
function chain(
  side: number,
  count: number,
  radius: number,
  wiggle: number,
): THREE.Mesh[] {
  return Array.from({ length: count }, (_, i) =>
    hairPart(
      ball(radius),
      [side * (0.44 + (i % 2) * wiggle), 1.36 - i * 0.14, -0.02 - i * 0.02],
      [1, 0.9, 1],
    ),
  );
}

function waves(): THREE.Object3D[] {
  const back = hairPart(
    new THREE.CylinderGeometry(0.42, 0.34, 0.9, 8),
    [0, 1.08, -0.28],
  );
  return [back, ...chain(-1, 5, 0.17, 0.08), ...chain(1, 5, 0.17, 0.08)];
}

function buns(): THREE.Object3D[] {
  const lumps = [-1, 1].map((side) =>
    hairPart(ball(0.23), [side * 0.33, 2.1, -0.08]),
  );
  const ties = [-1, 1].map((side) => tie([side * 0.3, 1.99, -0.05]));
  return [...sideLocks(0.3, 1.5), ...lumps, ...ties];
}

function braids(): THREE.Object3D[] {
  const ties = [-1, 1].map((side) => tie([side * 0.46, 0.74, -0.14]));
  return [...chain(-1, 5, 0.1, 0), ...chain(1, 5, 0.1, 0), ...ties];
}

function curls(): THREE.Object3D[] {
  // The ring goes around the back and the sides. It leaves the face free.
  const ring = Array.from({ length: 9 }, (_, i) => {
    const angle = 1 + i * 0.535;
    return hairPart(ball(0.17), [
      Math.sin(angle) * 0.5,
      1.78 - Math.abs(Math.sin(angle)) * 0.28,
      Math.cos(angle) * 0.45 - 0.08,
    ]);
  });
  const fringe = [-1, 0, 1].map((i) =>
    hairPart(ball(0.15), [i * 0.22, 2.0, 0.3]),
  );
  return [...ring, ...fringe];
}

const STYLES: Record<string, () => THREE.Object3D[]> = {
  ponytail,
  bob,
  waves,
  buns,
  braids,
  curls,
};

function fillHair(hair: THREE.Group, id: string): void {
  for (const old of [...hair.children]) {
    hair.remove(old);
    disposeTree(old);
  }
  hair.userData["style"] = id;
  const style = STYLES[id] ?? ponytail;
  hair.add(...buildCap(), ...style());
}

// Builds an empty hair group. setHair() fills it.
export function buildHair(): THREE.Group {
  const hair = new THREE.Group();
  hair.name = "hair";
  return hair;
}

// Builds the style again only when it changes. The color always updates.
// The old shapes are freed first, so the hair models never stack.
export function setHair(
  character: THREE.Group,
  id: string,
  color: number,
): void {
  const hair = character.getObjectByName("hair") as THREE.Group;
  if (hair.userData["style"] !== id) {
    fillHair(hair, id);
  }
  hair.traverse((node) => {
    if (node instanceof THREE.Mesh && node.userData["hair"]) {
      (node.material as THREE.MeshToonMaterial).color.setHex(color);
    }
  });
}
