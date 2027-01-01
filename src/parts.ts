import * as THREE from "three";

export type Vec3 = readonly [number, number, number];

// Each ring gives the center and the two radii of a cross section.
export type Ring = [
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
];

// Join the rings from top to bottom. Close both ends.
function faces(count: number, sides: number): number[] {
  const indices = [];
  const last = (count - 1) * sides;
  for (let row = 0; row < last; row += sides) {
    for (let i = 0; i < sides; i++) {
      const a = row + i;
      const b = row + ((i + 1) % sides);
      indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    indices.push(0, i, i + 1, last, last + i + 1, last + i);
  }
  return indices;
}

export function profile(rings: Ring[], sides: number): THREE.BufferGeometry {
  const vertices = [];
  for (const [x, y, z, width, depth] of rings) {
    for (let i = 0; i < sides; i++) {
      const angle = (2 * Math.PI * i) / sides;
      vertices.push(
        x + width * Math.sin(angle),
        y,
        z + depth * Math.cos(angle),
      );
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  shape.setIndex(faces(rings.length, sides));
  shape.computeVertexNormals();
  return shape;
}

let gradientMap: THREE.DataTexture | undefined;

// Three bands of light give the toon look.
function toonGradient(): THREE.DataTexture {
  if (!gradientMap) {
    gradientMap = new THREE.DataTexture(
      new Uint8Array([95, 174, 255]),
      3,
      1,
      THREE.RedFormat,
    );
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

export function part(
  geometry: THREE.BufferGeometry,
  color: number,
  position: Vec3,
  scale: Vec3 = [1, 1, 1],
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial> {
  const material = new THREE.MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  return mesh;
}

// Expand the back faces about the center of the part, not the model origin.
export function outlined<T extends THREE.Mesh>(mesh: T, scale = 1.027): T {
  const shell = part(mesh.geometry, 0x553b54, [0, 0, 0]);
  shell.name = "outline";
  shell.material.side = THREE.BackSide;
  mesh.geometry.computeBoundingBox();
  mesh.geometry
    .boundingBox!.getCenter(shell.position)
    .multiplyScalar(1 - scale);
  shell.scale.setScalar(scale);
  mesh.add(shell);
  return mesh;
}

// Outlines share shapes. Mirrored parts also share materials.
export function disposeTree(root: THREE.Object3D): void {
  const resources = new Set<THREE.BufferGeometry | THREE.Material>();
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      resources.add(node.geometry);
      resources.add(node.material);
    }
  });
  for (const resource of resources) resource.dispose();
}
