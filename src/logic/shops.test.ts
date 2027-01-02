import { describe, expect, it } from "vitest";
import { distance } from "./geometry";
import { createRouter } from "./path";
import {
  SHOP_SITES,
  TRIGGER_RADIUS,
  buildShops,
  createDoorTracker,
} from "./shops";
import { createTerrain } from "./terrain";
import { DOOR_GAP, TOWN, type Site } from "./townMap";
import { createWalker, stepWalker, walkTo } from "./walker";

const shops = buildShops(TOWN);
const terrain = createTerrain(TOWN);
const router = createRouter(terrain);
const salon = shops.find((s) => s.id === "salon")!;
const clothes = shops.find((s) => s.id === "clothes")!;

// The point one step outward from a door. It is on the street side.
function outside(site: Site, gap: number) {
  const d = {
    x: site.door.x - site.boundary.x,
    z: site.door.z - site.boundary.z,
  };
  const length = Math.hypot(d.x, d.z);
  return {
    x: site.door.x + (d.x / length) * gap,
    z: site.door.z + (d.z / length) * gap,
  };
}

describe("shops on the map", () => {
  it("uses the door anchor of a free house for each shop", () => {
    expect(shops.map((s) => s.id)).toEqual(["salon", "clothes"]);
    for (const shop of shops) {
      expect(shop.site.id).toBe(SHOP_SITES[shop.id]);
      expect(shop.site.type).toBe("house");
      expect(shop.exit).toBe(shop.site.door);
    }
  });

  it("keeps the two doors apart and away from the square", () => {
    expect(distance(salon.exit, clothes.exit)).toBeGreaterThan(10);
    for (const shop of shops) {
      expect(distance(shop.exit, TOWN.spawn)).toBeGreaterThan(10);
    }
  });

  it("makes the exit face away from the building and stand on free ground", () => {
    for (const shop of shops) {
      expect(terrain.canStand(shop.exit)).toBe(true);
      const out = {
        x: Math.sin(shop.exitHeading),
        z: Math.cos(shop.exitHeading),
      };
      const wall = {
        x: shop.exit.x - shop.site.boundary.x,
        z: shop.exit.z - shop.site.boundary.z,
      };
      expect(out.x * wall.x + out.z * wall.z).toBeGreaterThan(0);
    }
  });

  it("names the shops with different icons and invented names", async () => {
    const { STRINGS } = await import("../strings");
    const [a, b] = [STRINGS.shops.salon, STRINGS.shops.clothes];
    expect(a.icon).not.toBe(b.icon);
    expect(a.name).not.toBe(b.name);
  });
});

describe("door tracker", () => {
  for (const shop of shops) {
    describe(shop.id, () => {
      it("stays closed while the walker approaches and opens on overlap", () => {
        const tracker = createDoorTracker(shops);
        const far = outside(shop.site, TRIGGER_RADIUS + 0.5);
        expect(tracker.update(far)).toBeNull();
        expect(tracker.open()).toBeNull();
        expect(tracker.update(outside(shop.site, TRIGGER_RADIUS - 0.05))).toBe(
          shop.id,
        );
        expect(tracker.open()).toBe(shop);
        // It opens once.
        expect(tracker.update(shop.exit)).toBeNull();
      });

      it("blocks entry at the exit until the walker leaves the trigger", () => {
        const tracker = createDoorTracker(shops);
        tracker.update(shop.exit);
        expect(tracker.close()).toBe(shop);
        expect(tracker.open()).toBeNull();
        expect(tracker.update(shop.exit)).toBeNull();
        expect(
          tracker.update(outside(shop.site, TRIGGER_RADIUS - 0.05)),
        ).toBeNull();
        // Leave the trigger. The next visit works.
        expect(
          tracker.update(outside(shop.site, TRIGGER_RADIUS + 0.5)),
        ).toBeNull();
        expect(tracker.update(shop.exit)).toBe(shop.id);
      });

      it("does not open beside the door along the wall", () => {
        const tracker = createDoorTracker(shops);
        const d = {
          x: shop.exit.x - shop.site.boundary.x,
          z: shop.exit.z - shop.site.boundary.z,
        };
        const length = Math.hypot(d.x, d.z);
        // Walk along the wall. A wall keeps the walker at least its radius away.
        const side = { x: -d.z / length, z: d.x / length };
        const beside = {
          x: shop.exit.x + side.x * 2 - (d.x / length) * (DOOR_GAP - 0.45),
          z: shop.exit.z + side.z * 2 - (d.z / length) * (DOOR_GAP - 0.45),
        };
        expect(tracker.update(beside)).toBeNull();
      });
    });
  }

  it("unlocks only the door of the shop that the player asks for", () => {
    const tracker = createDoorTracker(shops);
    tracker.update(salon.exit);
    tracker.close();
    tracker.unlock(clothes);
    expect(tracker.update(salon.exit)).toBeNull();
    tracker.unlock(salon);
    expect(tracker.update(salon.exit)).toBe("salon");
  });

  it("closes nothing when no room is open", () => {
    const tracker = createDoorTracker(shops);
    expect(tracker.close()).toBeNull();
  });

  it("resets an open room and a lock", () => {
    const tracker = createDoorTracker(shops);
    tracker.update(salon.exit);
    tracker.reset();
    expect(tracker.open()).toBeNull();
    tracker.update(clothes.exit);
    tracker.close();
    tracker.reset();
    expect(tracker.update(clothes.exit)).toBe("clothes");
  });

  it("leaves the other door free after a visit", () => {
    const tracker = createDoorTracker(shops);
    tracker.update(salon.exit);
    tracker.close();
    expect(tracker.update(clothes.exit)).toBe("clothes");
  });
});

describe("walking to a door", () => {
  for (const shop of shops) {
    it(`opens the ${shop.id} when a click route reaches the door`, () => {
      const walker = createWalker(terrain);
      const tracker = createDoorTracker(shops);
      expect(walkTo(router, walker, shop.exit)).toBe(true);
      let opened = null;
      for (let i = 0; i < 2000 && !opened; i += 1) {
        stepWalker(terrain, walker, { forward: 0, turn: 0 }, 1 / 30);
        opened = tracker.update(walker);
      }
      expect(opened).toBe(shop.id);
    });

    it(`keeps the wall of the ${shop.site.id} closed when the walker pushes into it`, () => {
      const tracker = createDoorTracker(shops);
      const { boundary, door } = shop.site;
      const length = Math.hypot(door.x - boundary.x, door.z - boundary.z);
      const out = {
        x: (door.x - boundary.x) / length,
        z: (door.z - boundary.z) / length,
      };
      const side = { x: -out.z, z: out.x };
      // Start in the street, beside the door. Push into the wall with the keys.
      for (const offset of [-3, -2, 2, 3]) {
        const walker = createWalker(terrain);
        walker.x = door.x + side.x * offset + out.x;
        walker.z = door.z + side.z * offset + out.z;
        walker.heading = Math.atan2(-out.x, -out.z);
        expect(terrain.canStand(walker)).toBe(true);
        for (let i = 0; i < 90; i += 1) {
          stepWalker(terrain, walker, { forward: 1, turn: 0 }, 1 / 30);
          expect(tracker.update(walker)).toBeNull();
        }
        // The wall stopped the walker. It is still outside the door zone.
        expect(distance(walker, door)).toBeGreaterThan(TRIGGER_RADIUS);
        expect(distance(walker, boundary)).toBeGreaterThan(0);
      }
    });
  }
});
