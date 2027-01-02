import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type ToonMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>;

// An arm or a leg moves on its own, so it stays a separate object.
function isLimb(node: THREE.Object3D): boolean {
  return (node.userData["side"] ?? node.userData["leg"]) !== undefined;
}

// Lists the meshes below a node. It does not go into a limb.
function fixedMeshes(node: THREE.Object3D): ToonMesh[] {
  return node.children
    .filter((child) => !isLimb(child))
    .flatMap((child) => [
      ...(child instanceof THREE.Mesh ? [child as ToonMesh] : []),
      ...fixedMeshes(child),
    ]);
}

// A mirrored part needs the opposite corner order. If not, it shows its inside.
function flip(shape: THREE.BufferGeometry): void {
  const index = shape.index!;
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, first);
  }
}

// Writes the material color into the corners. The merged parts share a material.
function paintCorners(shape: THREE.BufferGeometry, mesh: ToonMesh): void {
  const { color, vertexColors } = mesh.material;
  const old = vertexColors ? shape.getAttribute("color") : undefined;
  const count = shape.getAttribute("position").count;
  const colors = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  for (let i = 0; i < count; i++) {
    const [r, g, b] = old ? [old.getX(i), old.getY(i), old.getZ(i)] : [1, 1, 1];
    const alpha = old?.itemSize === 4 ? old.getW(i) : 1;
    colors.setXYZW(i, color.r * r, color.g * g, color.b * b, alpha);
  }
  shape.setAttribute("color", colors);
}

// Copies a shape into the space of the root, with its color.
function baked(mesh: ToonMesh, toRoot: THREE.Matrix4): THREE.BufferGeometry {
  const shape = mesh.geometry.clone();
  const matrix = toRoot.clone().multiply(mesh.matrixWorld);
  paintCorners(shape, mesh);
  shape.applyMatrix4(matrix);
  if (matrix.determinant() < 0) flip(shape);
  shape.deleteAttribute("uv");
  return shape;
}

// Joins the fixed parts of a node. Each kind of material gives one draw call.
function mergeNode(root: THREE.Object3D): void {
  const meshes = fixedMeshes(root);
  const toRoot = root.matrixWorld.clone().invert();
  const kinds = new Map<string, ToonMesh[]>();
  for (const mesh of meshes) {
    const kind = `${mesh.material.side},${mesh.material.transparent}`;
    kinds.set(kind, [...(kinds.get(kind) ?? []), mesh]);
  }
  for (const mesh of meshes) mesh.removeFromParent();
  for (const group of kinds.values()) {
    const material = group[0]!.material.clone();
    material.color.setHex(0xffffff);
    material.vertexColors = true;
    const shapes = group.map((mesh) => baked(mesh, toRoot));
    root.add(new THREE.Mesh(mergeGeometries(shapes), material));
  }
}

// Joins the parts of a character that does not change its look.
// It keeps the picture, the arms and the legs. One figure has about 55 parts.
// Without this step, ten townspeople add more than 500 draw calls.
export function mergeFigure(body: THREE.Object3D): void {
  const limbs: THREE.Object3D[] = [];
  body.traverse((node) => {
    if (isLimb(node)) limbs.push(node);
  });
  body.updateMatrixWorld(true);
  for (const node of [body, ...limbs]) mergeNode(node);
}
