import * as THREE from "three";

export type Vec3 = readonly [number, number, number];

let gradientMap: THREE.DataTexture | undefined;

// Three bands of light give the toon look.
function toonGradient(): THREE.DataTexture {
  if (!gradientMap) {
    gradientMap = new THREE.DataTexture(
      new Uint8Array([150, 205, 255]),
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
): THREE.Mesh {
  const material = new THREE.MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  return mesh;
}

// Low segment counts keep every shape low-poly.
export function ball(radius: number): THREE.SphereGeometry {
  return new THREE.SphereGeometry(radius, 12, 9);
}

// Frees the shapes and materials of one part and all its children.
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      (node.material as THREE.Material).dispose();
    }
  });
}
