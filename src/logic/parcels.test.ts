import { describe, expect, it } from "vitest";
import { PARCEL_PRICES } from "../config";
import { boxContains, boxesOverlap, type Box } from "./geometry";
import { LOCAL_PLAYER, ownedBy, withOwner, type ParcelKind } from "./parcels";
import { createRouter } from "./path";
import { banksAt } from "./river";
import { SHOP_SITES } from "./shops";
import { createTerrain } from "./terrain";
import { TOWN, bankSide, inRiver, solidBoxes } from "./townMap";

const { parcels } = TOWN;
const TOUCH = 0.05;

// True if any part of the box, with a margin, is in the river.
function touchesRiver(box: Box, margin: number): boolean {
  const steps = [-1, -0.5, 0, 0.5, 1];
  return steps.some((s) =>
    steps.some((t) => {
      const x =
        box.x + Math.cos(box.a) * s * box.hu - Math.sin(box.a) * t * box.hv;
      const z =
        box.z + Math.sin(box.a) * s * box.hu + Math.cos(box.a) * t * box.hv;
      const { west, east } = banksAt(TOWN.river, z);
      return x >= west - margin && x <= east + margin;
    }),
  );
}

// Every area that is not for sale. It includes streets, landmarks and parks.
const others: Box[] = [
  ...TOWN.protectedAreas.map((a) => a.box),
  ...TOWN.streets.map((s) => s.box),
  ...TOWN.crossings.map((c) => c.deck),
  ...TOWN.paths,
  ...TOWN.market,
  ...TOWN.gardens,
  ...TOWN.furniture.map((f) => f.box),
  ...TOWN.pools,
  ...TOWN.trees,
  ...TOWN.sites
    .filter((s) => Object.values(SHOP_SITES).includes(s.id))
    .map((s) => s.boundary),
];

describe("parcel model", () => {
  it("is plain data that survives JSON", () => {
    expect(JSON.parse(JSON.stringify(parcels))).toEqual(parcels);
  });

  it("gives each parcel a stable unique string ID and a price", () => {
    const ids = parcels.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of parcels) {
      expect(p.id).toMatch(/^parcel-[a-z0-9-]+$/);
      expect(p.price).toBe(PARCEL_PRICES[p.kind]);
      expect(p.price).toBeGreaterThan(0);
      expect(p.owner).toBeNull();
    }
    expect(ids).toContain("parcel-plot-south-1");
    expect(ids).toContain("parcel-house-south-2");
  });

  it("keeps the reserved plots and the free houses, but not the shop houses", () => {
    const kinds = (kind: ParcelKind) =>
      parcels.filter((p) => p.kind === kind && p.id.includes(`${kind}-`));
    expect(kinds("plot").length).toBeGreaterThanOrEqual(4);
    const ids = parcels.map((p) => p.id);
    for (const site of TOWN.sites) {
      const shop = Object.values(SHOP_SITES).includes(site.id);
      expect(ids.includes(`parcel-${site.id}`)).toBe(!shop);
    }
  });

  it("divides the free land on both river banks", () => {
    for (const side of [1, -1]) {
      const found = parcels.filter((p) => bankSide(TOWN, p.box) === side);
      expect(found.length).toBeGreaterThan(20);
    }
  });

  it("sets and reads the owner without changing the map", () => {
    const id = "parcel-plot-south-1";
    const owned = withOwner(parcels, [id, "unknown"]);
    expect(owned.find((p) => p.id === id)?.owner).toBe(LOCAL_PLAYER);
    expect(ownedBy(owned, LOCAL_PLAYER)).toEqual([id]);
    expect(ownedBy(owned, "other")).toEqual([]);
    expect(withOwner(owned, [id], null).every((p) => p.owner === null)).toBe(
      true,
    );
    expect(parcels.every((p) => p.owner === null)).toBe(true);
  });
});

describe("parcel layout", () => {
  it("does not overlap or touch another parcel", () => {
    parcels.forEach((p, i) => {
      for (const q of parcels.slice(i + 1)) {
        expect(boxesOverlap(p.box, q.box, TOUCH), `${p.id} ${q.id}`).toBe(
          false,
        );
      }
    });
  });

  it("does not touch streets, landmarks, paths, parks, shops or other places", () => {
    for (const p of parcels) {
      for (const area of others) {
        expect(boxesOverlap(p.box, area, TOUCH), p.id).toBe(false);
      }
    }
  });

  it("stays out of the river and inside the town", () => {
    const { bounds } = TOWN;
    for (const p of parcels) {
      expect(touchesRiver(p.box, 2), p.id).toBe(false);
      expect(inRiver(TOWN, p.access), p.id).toBe(false);
      expect(p.box.x).toBeGreaterThan(bounds.minX);
      expect(p.box.x).toBeLessThan(bounds.maxX);
      expect(p.box.z).toBeGreaterThan(bounds.minZ);
      expect(p.box.z).toBeLessThan(bounds.maxZ);
    }
  });

  it("puts the access point outside its box and outside every other parcel", () => {
    for (const p of parcels) {
      expect(boxContains(p.box, p.access), p.id).toBe(false);
      expect(boxContains(p.box, p.access, 2), p.id).toBe(true);
      for (const q of parcels.filter((o) => o !== p)) {
        expect(boxContains(q.box, p.access), p.id).toBe(false);
      }
    }
  });

  it("gives each parcel a route from the square, also with a house on every parcel", () => {
    const built = {
      ...TOWN,
      market: [...TOWN.market, ...parcels.map((p) => p.box)],
    };
    expect(solidBoxes(built).length).toBeGreaterThan(parcels.length);
    const terrain = createTerrain(built);
    const router = createRouter(terrain);
    for (const p of parcels) {
      expect(terrain.canStand(p.access), p.id).toBe(true);
      expect(router.route(TOWN.spawn, p.access)?.at(-1), p.id).toEqual(
        p.access,
      );
    }
  });
});

describe("parcels and trees", () => {
  it("keeps trees off every parcel", () => {
    const parcelBoxes = parcels.map((p) => p.box);
    for (const tree of TOWN.trees) {
      expect(parcelBoxes.some((b: Box) => boxesOverlap(tree, b))).toBe(false);
    }
  });
});
