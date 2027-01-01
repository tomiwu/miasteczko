import * as THREE from "three";

export interface TestSceneHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  block: THREE.Mesh;
  step(deltaSeconds: number): void;
  resize(width: number, height: number): void;
}

export function createTestScene(
  width: number,
  height: number,
): TestSceneHandle {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfe8ff);

  const camera = new THREE.PerspectiveCamera(
    45,
    safeWidth / safeHeight,
    0.1,
    100,
  );
  camera.position.set(4, 3, 6);
  camera.lookAt(0, 0.6, 0);

  const ambient = new THREE.AmbientLight(0xffffff, 0.9);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xfff4d6, 1.1);
  sun.position.set(5, 8, 4);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshToonMaterial({ color: 0x8fd694 }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const block = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 1.4, 1.4),
    new THREE.MeshToonMaterial({ color: 0xff8fb1 }),
  );
  block.position.set(0, 0.7, 0);
  scene.add(block);

  return {
    scene,
    camera,
    block,
    step(deltaSeconds: number): void {
      block.rotation.y += deltaSeconds * 0.6;
    },
    resize(nextWidth: number, nextHeight: number): void {
      const w = Math.max(1, nextWidth);
      const h = Math.max(1, nextHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
  };
}
