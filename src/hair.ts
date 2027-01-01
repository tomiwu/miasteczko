import * as THREE from "three";
import { disposeTree, outlined, part, profile, type Ring } from "./parts";

function lock(rings: Ring[], sides = 6) {
  const shape = profile(rings, sides);
  const colors = [];
  for (const [, y] of rings) {
    // Light ridges and dark grooves keep the locks visible in each color.
    const sheen = Math.max(0, 0.23 - 2 * Math.abs(y - 1.9));
    for (let i = 0; i < sides; i++) {
      const angle = (2 * Math.PI * i) / sides;
      const light =
        0.87 + sheen + 0.18 * Math.cos(angle * Math.floor(sides / 2));
      colors.push(light, light, light);
    }
  }
  shape.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const mesh = part(shape, 0xffffff, [0, 0, 0]);
  mesh.material.vertexColors = true;
  mesh.userData["hair"] = true;
  return mesh;
}

function pair(rings: Ring[], sides = 6): THREE.Mesh[] {
  const right = lock(rings, sides);
  const left = right.clone();
  left.scale.x = -1;
  return [left, right];
}

// Hair that goes past the cap needs its own outline.
function outlinedPair(rings: Ring[], sides: number, scale: number) {
  return pair(rings, sides).map((mesh) => outlined(mesh, scale));
}

// Continue the crown down the back without a seam.
const BACKS: Record<string, Ring[]> = {
  bob: [
    [0, 1.61, -0.15, 0.554, 0.451],
    [0, 1.31, -0.214, 0.584, 0.404],
    [0, 1.16, -0.22, 0.516, 0.356],
    [0, 1.075, -0.234, 0.41, 0.265],
  ],
  waves: [
    [0, 1.59, -0.176, 0.539, 0.405],
    [0, 1.31, -0.3, 0.54, 0.325],
    [0, 1.06, -0.349, 0.591, 0.259],
    [0, 0.827, -0.355, 0.513, 0.198],
    [0, 0.663, -0.362, 0.328, 0.108],
  ],
};

const NAPE: Ring[] = [
  [0, 1.61, -0.1, 0.535, 0.45],
  [0, 1.42, -0.13, 0.48, 0.35],
  [0, 1.26, -0.14, 0.32, 0.23],
  [0, 1.21, -0.14, 0.16, 0.1],
];

function buildCap(style: string): THREE.Mesh[] {
  const cap = lock(
    [
      [0, 2.13, -0.04, 0.1, 0.11],
      [0, 2.08, -0.04, 0.29, 0.31],
      [0, 1.96, -0.06, 0.43, 0.44],
      [0, 1.8, -0.085, 0.515, 0.465],
      ...(BACKS[style] ?? NAPE),
    ],
    12,
  );
  const fringe = pair([
    [0.045, 2.11, 0.11, 0.065, 0.05],
    [0.12, 2.02, 0.27, 0.164, 0.11],
    [0.18, 1.89, 0.375, 0.221, 0.1],
    [0.29, 1.72, 0.377, 0.145, 0.09],
    [0.383, 1.58, 0.303, 0.087, 0.067],
    [0.435, 1.49, 0.236, 0.008, 0.01],
  ]);
  return [outlined(cap, 1.018), ...fringe];
}

function sideLocks(): THREE.Mesh[] {
  return pair([
    [0.32, 1.95, 0.21, 0.07, 0.08],
    [0.425, 1.79, 0.23, 0.107, 0.13],
    [0.454, 1.56, 0.214, 0.083, 0.13],
    [0.432, 1.29, 0.22, 0.064, 0.079],
    [0.335, 1.09, 0.2, 0.006, 0.008],
  ]);
}

function bangs(side: number) {
  const bang = lock([
    [0, 2.12, 0.13, 0.056, 0.04],
    [0.025, 1.995, 0.36, 0.14, 0.084],
    [0.047, 1.83, 0.458, 0.139, 0.071],
    [0.013, 1.685, 0.486, 0.082, 0.055],
    [-0.076, 1.58, 0.485, 0.006, 0.009],
  ]);
  bang.scale.x = side;
  return bang;
}

function ponytail(): THREE.Object3D[] {
  const tail = lock(
    [
      [0.32, 2.235, -0.37, 0.066, 0.07],
      [0.36, 2.18, -0.397, 0.165, 0.15],
      [0.427, 2.023, -0.434, 0.204, 0.2],
      [0.48, 1.76, -0.51, 0.18, 0.17],
      [0.546, 1.47, -0.506, 0.21, 0.18],
      [0.611, 1.25, -0.42, 0.213, 0.173],
      [0.631, 1.065, -0.35, 0.163, 0.13],
      [0.59, 0.87, -0.26, 0.099, 0.085],
      [0.58, 0.756, -0.216, 0.061, 0.051],
      [0.676, 0.678, -0.18, 0.009, 0.009],
    ],
    8,
  );
  tail.name = "ponytail";
  const ribbon = part(
    new THREE.SphereGeometry(0.146, 8, 5),
    0xffda93,
    [0.242, 2.017, -0.279],
  );
  return [bangs(-1), ...sideLocks(), ribbon, outlined(tail)];
}

function bob(): THREE.Object3D[] {
  const ends = outlinedPair(
    [
      [0.32, 1.98, 0.12, 0.068, 0.079],
      [0.415, 1.765, 0.125, 0.138, 0.206],
      [0.489, 1.48, 0.089, 0.103, 0.212],
      [0.5, 1.267, 0.065, 0.13, 0.198],
      [0.442, 1.14, 0.045, 0.103, 0.168],
      [0.34, 1.045, 0.051, 0.01, 0.021],
    ],
    8,
    1.04,
  );
  return [bangs(1), ...ends];
}

function waves(): THREE.Object3D[] {
  const outer = outlinedPair(
    [
      [0.315, 1.98, 0.094, 0.086, 0.107],
      [0.445, 1.775, 0.068, 0.128, 0.192],
      [0.513, 1.475, 0.025, 0.14, 0.21],
      [0.455, 1.292, -0.056, 0.129, 0.205],
      [0.577, 1.063, -0.102, 0.154, 0.188],
      [0.568, 0.927, -0.109, 0.14, 0.15],
      [0.46, 0.78, -0.13, 0.087, 0.097],
      [0.524, 0.662, -0.177, 0.008, 0.011],
    ],
    6,
    1.035,
  );
  const front = pair([
    [0.32, 1.84, 0.262, 0.077, 0.109],
    [0.447, 1.581, 0.266, 0.113, 0.115],
    [0.469, 1.46, 0.25, 0.092, 0.107],
    [0.389, 1.261, 0.21, 0.091, 0.1],
    [0.481, 1.107, 0.24, 0.092, 0.084],
    [0.469, 1.009, 0.245, 0.075, 0.073],
    [0.376, 0.891, 0.24, 0.044, 0.046],
    [0.416, 0.82, 0.23, 0.006, 0.007],
  ]);
  return [...outer, ...front];
}

function buns(): THREE.Object3D[] {
  const knots = outlinedPair(
    [
      [0.443, 2.243, -0.108, 0.071, 0.08],
      [0.462, 2.182, -0.107, 0.166, 0.174],
      [0.472, 2.052, -0.1, 0.203, 0.205],
      [0.434, 1.916, -0.098, 0.166, 0.173],
      [0.403, 1.865, -0.092, 0.091, 0.093],
    ],
    9,
    1.04,
  );
  return [...sideLocks(), ...knots];
}

function braids(): THREE.Object3D[] {
  const plaits = outlinedPair(
    [
      [0.311, 1.935, 0.217, 0.09, 0.108],
      [0.444, 1.734, 0.221, 0.106, 0.156],
      [0.46, 1.563, 0.164, 0.083, 0.133],
      [0.431, 1.469, 0.13, 0.042, 0.061],
    ],
    5,
    1.06,
  );
  for (let i = 0; i < 6; i++) {
    const x = 0.423 + (i % 2) * 0.063;
    const y = 1.665 - i * 0.158;
    const z = 0.113 + i * 0.035;
    plaits.push(
      ...outlinedPair(
        [
          [0.91 - x, y, z, 0.061, 0.066],
          [x, y - 0.091, z, 0.11 - i * 0.005, 0.11],
          [x, y - 0.159, z + 0.016, 0.107 - i * 0.005, 0.11],
          [0.91 - x, y - 0.247, z + 0.047, 0.034, 0.04],
        ],
        5,
        1.07,
      ),
    );
  }
  const ties = [-1, 1].map((side) =>
    part(new THREE.CylinderGeometry(0.079, 0.08, 0.061, 6), 0xff9eb7, [
      side * 0.46,
      0.684,
      0.33,
    ]),
  );
  const tips = outlinedPair(
    [
      [0.46, 0.68, 0.33, 0.059, 0.058],
      [0.47, 0.581, 0.343, 0.081, 0.079],
      [0.442, 0.51, 0.332, 0.011, 0.014],
    ],
    5,
    1.08,
  );
  return [...plaits, ...ties, ...tips];
}

function curls(): THREE.Object3D[] {
  const loops = [];
  for (let i = 0; i < 5; i++) {
    const angle = 1.07 + i * 0.46;
    const x = 0.493 * Math.sin(angle);
    const z = 0.465 * Math.cos(angle) - 0.041;
    const y = 1.84 + 0.092 * Math.cos(angle);
    loops.push(
      ...outlinedPair(
        [
          [x * 0.6, y, z * 0.64, 0.092, 0.104],
          [x, y - 0.144, z, 0.157, 0.159],
          [x * 0.97, y - 0.289, z + 0.042, 0.134, 0.14],
          [x * 1.085, y - 0.423, z, 0.156, 0.163],
          [x * 0.994, y - 0.554, z - 0.04, 0.123, 0.126],
          [x * 0.795, y - 0.628, z, 0.016, 0.021],
        ],
        5,
        1.05,
      ),
    );
  }
  return loops;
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
  disposeTree(hair);
  hair.clear();
  hair.userData["style"] = id;
  const style = STYLES[id] ?? ponytail;
  hair.add(...buildCap(id), ...style());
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
