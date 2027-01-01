import * as THREE from "three";
import { applyLook, createCharacter } from "./character";
import type { Look } from "./choices";

export const TURN_STEP = Math.PI / 4;
const TURN_SPEED = 9;
const SNAP_DISTANCE = 0.002;
const FOV = 30;
// The character and its pedestal must stay inside this box.
const HALF_HEIGHT = 1.8;
const HALF_WIDTH = 0.95;
const TARGET_Y = 1.0;

export interface PreviewHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  character: THREE.Group;
  turnBy(steps: number): void;
  // Shows a new look at once. It keeps the turn angle.
  setLook(look: Look): void;
  step(deltaSeconds: number): void;
  resize(width: number, height: number): void;
  yawDegrees(): number;
}

// Returns the camera distance that keeps the whole box in view.
export function fitDistance(aspect: number): number {
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  return Math.max(HALF_HEIGHT / tanHalf, HALF_WIDTH / (tanHalf * aspect));
}

function addLights(scene: THREE.Scene): void {
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const sun = new THREE.DirectionalLight(0xfff4d6, 1.6);
  sun.position.set(3, 6, 5);
  scene.add(sun);
}

function createPedestal(): THREE.Mesh {
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.95, 0.08, 24),
    new THREE.MeshToonMaterial({ color: 0xd9c8f5 }),
  );
  pedestal.position.y = -0.04;
  return pedestal;
}

export function createPreview(width: number, height: number): PreviewHandle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd6f0ff);
  addLights(scene);
  scene.add(createPedestal());

  const pivot = new THREE.Group();
  const character = createCharacter();
  pivot.add(character);
  scene.add(pivot);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  let targetYaw = 0;

  const resize = (nextWidth: number, nextHeight: number): void => {
    camera.aspect = Math.max(1, nextWidth) / Math.max(1, nextHeight);
    camera.position.set(0, TARGET_Y + 0.25, fitDistance(camera.aspect));
    camera.lookAt(0, TARGET_Y, 0);
    camera.updateProjectionMatrix();
  };
  resize(width, height);

  return {
    scene,
    camera,
    character,
    resize,
    turnBy(steps: number): void {
      targetYaw += steps * TURN_STEP;
    },
    setLook(look: Look): void {
      applyLook(character, look);
    },
    step(deltaSeconds: number): void {
      const distance = targetYaw - pivot.rotation.y;
      pivot.rotation.y =
        Math.abs(distance) < SNAP_DISTANCE
          ? targetYaw
          : pivot.rotation.y +
            distance * (1 - Math.exp(-deltaSeconds * TURN_SPEED));
    },
    yawDegrees(): number {
      const degrees = Math.round(THREE.MathUtils.radToDeg(pivot.rotation.y));
      return ((degrees % 360) + 360) % 360;
    },
  };
}
