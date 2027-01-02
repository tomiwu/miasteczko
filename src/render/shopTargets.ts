import * as THREE from "three";
import type { Shop } from "../logic/shops";

// The click box is larger than the building on each side. It also holds the sign.
// The space to the next building is larger than this margin.
export const TARGET_MARGIN = 1;
// Above the chimney of the highest shop.
export const TARGET_HEIGHT = 9;

interface ShopTarget {
  shop: Shop;
  box: THREE.Mesh;
  // The group with the walls, the door and the sign.
  building: THREE.Object3D;
}

// The box is not in the scene. It costs no draw call.
function buildTarget(town: THREE.Group, shop: Shop): ShopTarget {
  const { x, z, hu, hv, a } = shop.site.boundary;
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(
      (hu + TARGET_MARGIN) * 2,
      TARGET_HEIGHT,
      (hv + TARGET_MARGIN) * 2,
    ),
  );
  const building = town.getObjectByName(shop.site.id)!.parent!;
  box.position.set(x, building.position.y + TARGET_HEIGHT / 2, z);
  box.rotation.y = -a;
  box.updateMatrixWorld();
  return { shop, box, building };
}

// Trees, lamps and price signs do not block a click. Other buildings do.
function blocks(object: THREE.Object3D): boolean {
  const { solids, decor } = object.userData;
  return object.visible && solids !== undefined && !decor;
}

// Returns a function that finds the shop under a click ray.
// A shop that the view hides, or that is behind a building, gets no click.
export function createShopPicker(
  town: THREE.Group,
  shops: readonly Shop[],
): (ray: THREE.Raycaster) => Shop | null {
  town.updateMatrixWorld(true);
  const targets = shops.map((shop) => buildTarget(town, shop));
  const gapTo = (ray: THREE.Raycaster, object: THREE.Object3D): number =>
    ray.intersectObject(object)[0]?.distance ?? Infinity;
  const inFront = (ray: THREE.Raycaster, { box, building }: ShopTarget) => {
    // From inside the margin, the ray misses the front faces of the box.
    const gap = Math.min(gapTo(ray, box), gapTo(ray, building));
    return (
      gap < Infinity &&
      !town.children.some(
        (other) =>
          other !== building && blocks(other) && gapTo(ray, other) < gap,
      )
    );
  };
  return (ray) =>
    targets.find((t) => t.building.visible && inFront(ray, t))?.shop ?? null;
}
