import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PARCEL_PRICES } from "../config";
import { boxContains, boxesOverlap, strip, type Box } from "./geometry";
import { HOUSING_AREAS, housingBoxes } from "./housing";
import { LOCAL_PLAYER, ownedBy, withOwner, type ParcelKind } from "./parcels";
import { createRouter } from "./path";
import { banksAt } from "./river";
import { SHOP_SITES } from "./shops";
import { createTerrain } from "./terrain";
import { SCALE, TOWN, bankSide, inRiver, solidBoxes } from "./townMap";

const { parcels } = TOWN;
const parcelBoxes = parcels.map((p) => p.box);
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
  // The open ground in front of each landmark door.
  ...TOWN.landmarks.map(({ parts, door }) => {
    const line = strip(parts[0]!, door, 1);
    return { ...line, hu: line.hu + 10 };
  }),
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
    expect(ids).toContain("parcel-plot-east-1");
    expect(ids).toContain("parcel-house-south-2");
  });

  it("keeps the reserved plots and the free houses, but not the shop houses", () => {
    const kinds = (kind: ParcelKind) =>
      parcels.filter((p) => p.kind === kind && p.id.includes(`${kind}-`));
    expect(kinds("plot").length).toBe(2);
    expect(kinds("house").length).toBe(3);
    const ids = parcels.map((p) => p.id);
    for (const site of TOWN.sites) {
      const shop = Object.values(SHOP_SITES).includes(site.id);
      // A site outside the housing areas is not a parcel. See the zoning plan.
      if (shop) expect(ids).not.toContain(`parcel-${site.id}`);
    }
  });

  it("has 12 parcels: 3 houses for sale and 9 plots", () => {
    expect(parcels.length).toBe(12);
    expect(parcels.filter((p) => p.kind === "house").length).toBe(3);
    expect(parcels.filter((p) => p.kind === "plot").length).toBe(9);
  });

  it("keeps all parcels on the old town bank, and none on the southwest bank", () => {
    for (const p of parcels) {
      expect(bankSide(TOWN, p.box), p.id).toBe(1);
    }
  });

  it("sets and reads the owner without changing the map", () => {
    const id = "parcel-plot-east-1";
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
  // A save keeps the IDs. If this test fails, a change to the map or to the
  // layout moved a parcel. An old save can then lose a parcel.
  // The game ignores a saved ID that is not on the map. It does not fail.
  it("keeps each ID at the same place", () => {
    const places = parcels.map(
      ({ id, box }) => `${id} ${box.x.toFixed(1)} ${box.z.toFixed(1)}`,
    );
    const hash = createHash("sha256").update(places.join("\n")).digest("hex");
    expect(hash.slice(0, 16)).toBe("d0440afef90e42a0");
  });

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
    for (const tree of TOWN.trees) {
      expect(parcelBoxes.some((b: Box) => boxesOverlap(tree, b))).toBe(false);
    }
  });
});

// The 12 parcels of the zoning plan. The IDs stay stable for old saves.
const PLAN = [
  "parcel-house-south-1 22.6 28.9",
  "parcel-house-south-2 36.7 41.6",
  "parcel-house-south-3 62.7 91.5",
  "parcel-plot-north-1 20.0 -10.7",
  "parcel-grass-3-124 41.1 -10.9",
  "parcel-grass-2-129 46.3 -20.0",
  "parcel-plot-east-1 56.7 1.3",
  "parcel-grass-6-130 47.3 21.3",
  "parcel-grass-7-126 43.2 30.4",
  "parcel-grass-9-137 54.1 51.0",
  "parcel-grass-10-143 60.3 62.4",
  "parcel-grass-11-147 64.2 71.5",
];

describe("zoning plan", () => {
  const areas = housingBoxes(SCALE);

  it("keeps exactly the parcels of the plan, at the places of the plan", () => {
    for (const line of PLAN) {
      const [id, x, z] = line.split(" ");
      const p = parcels.find((q) => q.id === id)!;
      expect(p, id).toBeDefined();
      expect(p.box.x, id).toBeCloseTo(Number(x), 0);
      expect(p.box.z, id).toBeCloseTo(Number(z), 0);
    }
    expect(parcels.map((p) => p.id).sort()).toEqual(
      PLAN.map((line) => line.split(" ")[0]).sort(),
    );
  });

  it("keeps the kinds of the plan", () => {
    for (const p of parcels) {
      expect(p.kind, p.id).toBe(p.id.includes("-house-") ? "house" : "plot");
    }
  });

  it("removes the parcels of the green area and the service area", () => {
    const ids = parcels.map((p) => p.id);
    expect(ids).not.toContain("parcel-plot-north-2");
    expect(ids).not.toContain("parcel-plot-south-1");
    expect(ids.filter((id) => id.startsWith("parcel-grass-")).length).toBe(7);
  });

  it("has a housing area list in layout metres with a unique ID for each area", () => {
    expect(new Set(HOUSING_AREAS.map((a) => a.id)).size).toBe(
      HOUSING_AREAS.length,
    );
    expect(areas.length).toBe(HOUSING_AREAS.length);
  });

  it("puts the centre of each parcel inside an allowed area", () => {
    for (const p of parcels) {
      expect(
        areas.some((area) => boxContains(area, p.box)),
        p.id,
      ).toBe(true);
    }
  });

  it("keeps the old town core, the parks and the beach out of the housing areas", () => {
    // A street can cross a housing area. A parcel keeps off the street.
    const streets = TOWN.streets.map((s) => s.id);
    for (const a of TOWN.protectedAreas.filter(
      (q) => !streets.includes(q.id),
    )) {
      for (const area of areas) {
        expect(boxesOverlap(area, a.box), a.id).toBe(false);
      }
    }
    for (const area of areas) {
      expect(boxesOverlap(area, TOWN.square), "square").toBe(false);
      expect(boxesOverlap(area, TOWN.park), "park").toBe(false);
      expect(boxesOverlap(area, TOWN.beach), "beach").toBe(false);
    }
  });

  it("puts every housing area on the old town bank", () => {
    for (const area of areas) {
      expect(bankSide(TOWN, area), "centre").toBe(1);
    }
  });

  it("keeps parcels off the square, the church grounds, the river banks and the bridges", () => {
    const protectedIds = ["square", "church-grounds", "park", "thermal-park"];
    for (const p of parcels) {
      for (const a of TOWN.protectedAreas.filter((q) =>
        protectedIds.includes(q.id),
      )) {
        expect(boxesOverlap(p.box, a.box), `${p.id} ${a.id}`).toBe(false);
      }
      expect(boxesOverlap(p.box, TOWN.beach), p.id).toBe(false);
      for (const c of TOWN.crossings) {
        expect(boxesOverlap(p.box, c.deck), `${p.id} ${c.id}`).toBe(false);
      }
      expect(touchesRiver(p.box, 2), p.id).toBe(false);
    }
  });

  it("ignores the old parcel IDs of a save", () => {
    const owned = withOwner(parcels, [
      "parcel-grass-0-24",
      "parcel-plot-south-1",
    ]);
    expect(ownedBy(owned, LOCAL_PLAYER)).toEqual([]);
    expect(owned.length).toBe(12);
  });
});
