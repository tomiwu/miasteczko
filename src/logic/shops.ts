import { distance, type Point } from "./geometry";
import type { Site, TownMap } from "./townMap";

export type ShopId = "salon" | "clothes";

// The walker enters when it stands this close to the door anchor.
// A wall keeps the walker farther away, so a wall never opens a room.
export const TRIGGER_RADIUS = 0.6;

// Each shop uses the door anchor of one free house on the map.
export const SHOP_SITES: Readonly<Record<ShopId, string>> = {
  salon: "house-north-1",
  clothes: "house-east-1",
};

export interface Shop {
  readonly id: ShopId;
  readonly site: Site;
  // Just outside the door. The walker returns here after a visit.
  readonly exit: Point;
  // The walker faces away from the building at the exit.
  readonly exitHeading: number;
}

export function buildShops(map: TownMap): Shop[] {
  const ids = Object.keys(SHOP_SITES) as ShopId[];
  return ids.map((id) => {
    const site = map.sites.find((s) => s.id === SHOP_SITES[id]) as Site;
    const { boundary, door } = site;
    return {
      id,
      site,
      exit: door,
      exitHeading: Math.atan2(door.x - boundary.x, door.z - boundary.z),
    };
  });
}

export interface DoorTracker {
  // On a walk to a shop, ignore other doors along the route.
  update(walker: Point, destination?: Shop): ShopId | null;
  // The shop that is open now, or null.
  open(): Shop | null;
  // Closes the open shop. The same door stays locked until the walker leaves it.
  close(): Shop | null;
  // Unlocks the door of one shop. The player asked for this shop again.
  // The lock of a different shop stays.
  unlock(shop: Shop): void;
  reset(): void;
}

export function createDoorTracker(shops: readonly Shop[]): DoorTracker {
  let open: Shop | null = null;
  let locked: Shop | null = null;
  const near = (shop: Shop, p: Point): boolean =>
    distance(shop.exit, p) <= TRIGGER_RADIUS;
  // A locked door opens again after the walker leaves its zone.
  const release = (p: Point): void => {
    locked = locked && near(locked, p) ? locked : null;
  };
  const doorAt = (p: Point, destination?: Shop): Shop | null =>
    shops.find(
      (shop) =>
        (!destination || shop === destination) &&
        shop !== locked &&
        near(shop, p),
    ) ?? null;
  return {
    update(walker, destination): ShopId | null {
      if (open) {
        return null;
      }
      release(walker);
      open = doorAt(walker, destination);
      return open?.id ?? null;
    },
    open: () => open,
    close(): Shop | null {
      const closed = open;
      locked = closed;
      open = null;
      return closed;
    },
    unlock(shop): void {
      locked = locked === shop ? null : locked;
    },
    reset(): void {
      open = null;
      locked = null;
    },
  };
}
