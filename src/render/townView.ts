import * as THREE from "three";
import { applyLook, createCharacter } from "../character";
import type { Look } from "../choices";
import { createGait, moveSpeed, stepGait, type Gait } from "../logic/gait";
import { sidePoint, strip, type Point } from "../logic/geometry";
import { createRelief } from "../logic/heights";
import type { OtherCharacter } from "../logic/otherCharacter";
import { createRouter } from "../logic/path";
import {
  buildShops,
  createDoorTracker,
  type Shop,
  type ShopId,
} from "../logic/shops";
import { createCrowd } from "../logic/townsfolk";
import { createTerrain } from "../logic/terrain";
import { TOWN, withAllSitesBuilt, type TownMap } from "../logic/townMap";
import {
  createWalker,
  stepWalker,
  walkTo,
  type Controls,
  type Walker,
} from "../logic/walker";
import { createOthers } from "./others";
import { applyGait } from "./pose";
import { createShopPicker } from "./shopTargets";
import {
  buildOverheadMarks,
  buildTownScene,
  hideBlockers,
  showStrongBorders,
  signName,
} from "./townScene";

const FOV = 59;
// The play camera stands behind the character and above it.
export const CAMERA_BACK = 9;
export const CAMERA_UP = 5.5;
const LOOK_AHEAD = 4;
// The distance from a landmark door in a test view.
const VISIT_GAP = 9;
// Less than the character radius. A wall at the side of the player stays in view.
const SIGHT_HALF = 0.4;
// Less than SIGHT_HALF. A larger value cuts open the houses beside the camera.
const NEAR = 0.3;
// The overhead camera stays above the tallest roof and mark.
const MARK_CLEARANCE = 20;
// The target ring lies just above the ground. Its color is not a test mark color.
const TARGET_COLOR = 0xffe14d;
const TARGET_LIFT = 0.14;

export interface TownView {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  walker: Walker;
  character: THREE.Group;
  // The walk cycle of the character. The swing is zero when it stands.
  gait(): Readonly<Gait>;
  // The townspeople. Each one is a generic character for the renderer.
  others(): readonly OtherCharacter[];
  // The ring on the end of a click route. It is hidden when there is no route.
  target: THREE.Object3D;
  press(key: string, down: boolean): void;
  // Releases all keys. A page without focus gets no key-up event.
  releaseKeys(): void;
  // Walks to the point under a screen position. Uses -1 to 1 coordinates.
  // A click on a shop or its sign walks to the shop door.
  click(ndcX: number, ndcY: number): boolean;
  // Walks to the door of a shop. The shop opens on arrival.
  walkToShop(id: ShopId): boolean;
  setLook(look: Look): void;
  setOverhead(on: boolean): void;
  isOverhead(): boolean;
  step(deltaSeconds: number): void;
  resize(width: number, height: number): void;
  // Hides the signs of the parcels that the player owns. Shows the others.
  setOwned(ids: readonly string[]): void;
  // Puts the character on the square. New and restored visits both start here.
  toSquare(): void;
  // For the test views only. Put the character near a landmark door or a bridge.
  // An unknown name has no effect.
  visit(id: string | null): void;
  // True while a shop room is open. The town ignores input then.
  roomOpen(): boolean;
  // Closes the room. The character stands outside the same door.
  leaveRoom(): void;
}

// Routes from the square to every site door. They show in the overhead view.
// They do not go over a reserved site.
function routesToSites(map: TownMap): Map<string, Point[]> {
  const router = createRouter(createTerrain(withAllSitesBuilt(map)));
  return new Map(
    map.sites.map((site) => [
      site.id,
      router.route(map.spawn, site.door) ?? [],
    ]),
  );
}

export function controlsFrom(keys: ReadonlySet<string>): Controls {
  const axis = (plus: string, minus: string): number =>
    Number(keys.has(plus)) - Number(keys.has(minus));
  return {
    forward: axis("ArrowUp", "ArrowDown"),
    turn: axis("ArrowLeft", "ArrowRight"),
  };
}

export function createTownView(
  width: number,
  height: number,
  map: TownMap = TOWN,
  onEnter: (shop: ShopId) => void = () => undefined,
): TownView {
  const terrain = createTerrain(map);
  const router = createRouter(terrain);
  const walker = createWalker(terrain);
  const keys = new Set<string>();
  const shops = buildShops(map);
  const doors = createDoorTracker(shops);
  const scene = new THREE.Scene();
  const haze = new THREE.Fog(0xbfeaff, 32, 48);
  scene.background = haze.color;
  scene.fog = haze;
  scene.add(new THREE.HemisphereLight(0xfffaff, 0xe3d5ff, 1.25));
  const sun = new THREE.DirectionalLight(0xfff4d6, 1.85);
  sun.position.set(-60, 120, 80);
  scene.add(sun);
  const relief = createRelief(map);
  const town = buildTownScene(map, relief);
  scene.add(town);
  const pickShop = createShopPicker(town, shops);
  // The view takes a sign out of the town for an owned parcel.
  const signs = new Map(
    map.parcels
      .filter((p) => p.owner === null)
      .map((p) => [p.id, town.getObjectByName(signName(p.id))!]),
  );
  const marks = buildOverheadMarks(map, routesToSites(map));
  marks.visible = false;
  scene.add(marks);
  const character = createCharacter();
  scene.add(character);
  let gait = createGait();
  const crowd = createCrowd(terrain, router);
  const heightAt = relief.walk;
  const others = createOthers(heightAt);
  scene.add(others.group);
  let clock = 0;
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.72, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x674768,
      transparent: true,
      opacity: 0.23,
    }),
  );
  scene.add(shadow);
  const target = new THREE.Mesh(
    new THREE.RingGeometry(1, 1.8, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: TARGET_COLOR, fog: false }),
  );
  target.visible = false;
  scene.add(target);

  const camera = new THREE.PerspectiveCamera(FOV, 1, NEAR, haze.far);
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const raycaster = new THREE.Raycaster();
  const ground = town.getObjectByName("ground")!;

  // The ring stays on the last route point until the walker arrives.
  const placeTarget = (): void => {
    const goal = walker.route.at(-1);
    target.visible = goal !== undefined;
    if (goal) {
      target.position.set(goal.x, heightAt(goal) + TARGET_LIFT, goal.z);
    }
  };
  let destination: Shop | undefined;
  const walk = (goal: Point, shop?: Shop): boolean => {
    destination = shop;
    const walks = walkTo(router, walker, goal);
    placeTarget();
    return walks;
  };
  // The player can stand at the locked door after a visit. Open it again.
  const walkToDoor = (shop: Shop): boolean => {
    doors.unlock(shop);
    return walk(shop.exit, shop);
  };
  const placeCharacter = (): void => {
    const ground = heightAt(walker);
    character.position.set(walker.x, ground, walker.z);
    character.rotation.y = walker.heading;
    applyGait(character, gait, ground);
    // The shadow stays on the ground when the body bounces.
    shadow.position.set(walker.x, ground + 0.09, walker.z);
  };
  // The camera follows the heading. It always looks over the shoulder.
  const placeCamera = (): void => {
    const fx = Math.sin(walker.heading);
    const fz = Math.cos(walker.heading);
    const y = heightAt(walker);
    camera.position.set(
      walker.x - fx * CAMERA_BACK,
      CAMERA_UP + y,
      walker.z - fz * CAMERA_BACK,
    );
    camera.up.set(0, 1, 0);
    camera.lookAt(
      walker.x + fx * LOOK_AHEAD,
      3.5 + y,
      walker.z + fz * LOOK_AHEAD,
    );
    camera.updateMatrixWorld();
    projection.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    hideBlockers(
      town,
      strip(walker, camera.position, SIGHT_HALF),
      frustum.setFromProjectionMatrix(projection),
    );
  };
  // The test view looks straight down. North is at the top of the screen.
  const placeOverhead = (): void => {
    const { bounds } = map;
    const centreX = (bounds.minX + bounds.maxX) / 2;
    const centreZ = (bounds.minZ + bounds.maxZ) / 2;
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const fit = Math.max(
      (bounds.maxZ - bounds.minZ) / 2 / tan,
      (bounds.maxX - bounds.minX) / 2 / (tan * camera.aspect),
    );
    camera.position.set(centreX, fit + MARK_CLEARANCE, centreZ);
    camera.up.set(0, 0, -1);
    camera.lookAt(centreX, 0, centreZ);
    hideBlockers(town);
  };
  const place = (): void => {
    placeCharacter();
    placeTarget();
    if (marks.visible) {
      placeOverhead();
    } else {
      placeCamera();
    }
    // The bubbles face the camera, so the camera moves first.
    others.update(crowd.people, clock, camera);
  };
  const view: TownView = {
    scene,
    camera,
    walker,
    character,
    gait: () => gait,
    others: () => crowd.people,
    target,
    press(key, down): void {
      if (down && !doors.open()) {
        keys.add(key);
      } else {
        keys.delete(key);
      }
    },
    releaseKeys: () => keys.clear(),
    click(ndcX, ndcY): boolean {
      if (doors.open()) {
        return false;
      }
      raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
      // The camera measures depth. A ray near the edge travels farther.
      const forward = camera.getWorldDirection(new THREE.Vector3());
      const depth = raycaster.ray.direction.dot(forward);
      raycaster.near = camera.near / depth;
      raycaster.far = camera.far / depth;
      const shop = pickShop(raycaster);
      if (shop) {
        return walkToDoor(shop);
      }
      // A downhill click can reach the ground just past the fog limit.
      raycaster.far = Infinity;
      const hit = raycaster.intersectObject(ground)[0]?.point;
      return hit !== undefined && walk({ x: hit.x, z: hit.z });
    },
    walkToShop: (id) =>
      !doors.open() && walkToDoor(shops.find((shop) => shop.id === id)!),
    setLook: (look) => applyLook(character, look),
    setOwned(ids): void {
      for (const [id, sign] of signs) {
        if (ids.includes(id)) {
          town.remove(sign);
        } else {
          town.add(sign);
        }
      }
    },
    setOverhead(on): void {
      marks.visible = on;
      showStrongBorders(town, on);
      scene.fog = on ? null : haze;
      // A far camera needs a larger near value. If not, the ground layers flicker.
      camera.near = on ? MARK_CLEARANCE : NEAR;
      camera.far = on ? 3000 : haze.far;
      camera.updateProjectionMatrix();
      place();
    },
    isOverhead: () => marks.visible,
    step(deltaSeconds): void {
      if (doors.open()) {
        return;
      }
      const from = { x: walker.x, z: walker.z };
      stepWalker(terrain, walker, controlsFrom(keys), deltaSeconds);
      stepGait(
        gait,
        deltaSeconds,
        moveSpeed(from, walker, walker.heading, deltaSeconds),
      );
      crowd.step(deltaSeconds, walker);
      clock += deltaSeconds;
      place();
      const entered = doors.update(
        walker,
        walker.route.length ? destination : undefined,
      );
      if (entered) {
        // The room opens once. The walk stops with it.
        keys.clear();
        walker.route = [];
        onEnter(entered);
      }
    },
    resize(nextWidth, nextHeight): void {
      camera.aspect = Math.max(1, nextWidth) / Math.max(1, nextHeight);
      camera.updateProjectionMatrix();
      place();
    },
    toSquare(): void {
      Object.assign(walker, createWalker(terrain));
      gait = createGait();
      keys.clear();
      doors.reset();
      place();
    },
    visit(id): void {
      const crossing = map.crossings.find((c) => c.id === id);
      if (crossing) {
        const { deck } = crossing;
        const p = sidePoint(deck, "E", 4);
        Object.assign(walker, p, {
          heading: Math.atan2(deck.x - p.x, deck.z - p.z),
        });
        place();
        return;
      }
      const landmark = map.landmarks.find((l) => l.id === id);
      if (landmark) {
        const { door, parts } = landmark;
        const heading = Math.atan2(parts[0]!.x - door.x, parts[0]!.z - door.z);
        walker.x = door.x - Math.sin(heading) * VISIT_GAP;
        walker.z = door.z - Math.cos(heading) * VISIT_GAP;
        walker.heading = heading;
        place();
      }
    },
    roomOpen: () => doors.open() !== null,
    leaveRoom(): void {
      const shop = doors.close();
      if (shop) {
        walker.x = shop.exit.x;
        walker.z = shop.exit.z;
        walker.heading = shop.exitHeading;
      }
      walker.route = [];
      gait = createGait();
      keys.clear();
      place();
    },
  };
  view.resize(width, height);
  return view;
}
