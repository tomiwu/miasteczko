import { describe, expect, it } from "vitest";
import {
  EYES,
  HAIR_COLORS,
  HAIR_STYLES,
  NAMES,
  SHOP_OUTFITS,
  SKIN_TONES,
} from "../choices";
import { distance, type Point } from "./geometry";
import { EMOTES } from "./otherCharacter";
import { createRouter } from "./path";
import { buildShops } from "./shops";
import { createTerrain } from "./terrain";
import { CHARACTER_RADIUS, TOWN } from "./townMap";
import {
  CROWD_SEED,
  CROWD_SIZE,
  WAVE_COOLDOWN,
  WAVE_RANGE,
  WAVE_TIME,
  buildStops,
  createCrowd,
  type Crowd,
} from "./townsfolk";

const terrain = createTerrain(TOWN);
const router = createRouter(terrain);
const DT = 1 / 30;
// Far from every street. Nobody waves at this player.
const FAR: Point = { x: 1e5, z: 1e5 };

function run(
  crowd: Crowd,
  seconds: number,
  player: Point,
  each: () => void = () => undefined,
): void {
  for (let t = 0; t < seconds; t += DT) {
    crowd.step(DT, player);
    each();
  }
}

function places(crowd: Crowd): string[] {
  return crowd.people.map((p) => `${p.x.toFixed(4)},${p.z.toFixed(4)}`);
}

describe("buildStops", () => {
  const stops = buildStops(terrain);

  it("lets a townsperson stand on every stop", () => {
    expect(stops.length).toBeGreaterThan(CROWD_SIZE);
    for (const stop of stops) {
      expect(terrain.canStand(stop.point)).toBe(true);
    }
  });

  it("pauses at shop doors and at benches", () => {
    for (const shop of buildShops(TOWN)) {
      const stop = stops.find((s) => s.point === shop.exit);
      expect(stop?.pause).toBeGreaterThan(0);
    }
    const benches = TOWN.furniture.filter((f) => f.kind === "bench");
    const paused = stops.filter((s) => s.pause > 0);
    expect(paused.length).toBeGreaterThan(benches.length);
  });

  it("includes street points without a pause", () => {
    expect(stops.some((s) => s.pause === 0)).toBe(true);
  });
});

describe("createCrowd", () => {
  it("makes 8 to 12 townspeople with unique ids", () => {
    const { people } = createCrowd(terrain, router);
    expect(people.length).toBeGreaterThanOrEqual(8);
    expect(people.length).toBeLessThanOrEqual(12);
    expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
  });

  it("gives each one an invented look from the player options", () => {
    const { people } = createCrowd(terrain, router);
    const ids = (list: readonly { id: string }[]): string[] =>
      list.map((o) => o.id);
    for (const { look } of people) {
      expect(ids(NAMES)).toContain(look.name);
      expect(ids(SKIN_TONES)).toContain(look.skin);
      expect(ids(EYES)).toContain(look.eyes);
      expect(ids(HAIR_STYLES)).toContain(look.hairStyle);
      expect(ids(HAIR_COLORS)).toContain(look.hairColor);
      expect(ids(SHOP_OUTFITS)).toContain(look.outfit);
    }
    const looks = new Set(people.map((p) => JSON.stringify(p.look)));
    expect(looks.size).toBeGreaterThan(1);
  });

  it("starts each one away from the player start", () => {
    for (const p of createCrowd(terrain, router).people) {
      expect(distance(p, TOWN.spawn)).toBeGreaterThan(5);
    }
  });

  it("is the same for the same seed and different for another seed", () => {
    const a = createCrowd(terrain, router, CROWD_SEED);
    const b = createCrowd(terrain, router, CROWD_SEED);
    const c = createCrowd(terrain, router, CROWD_SEED + 1);
    run(a, 40, FAR);
    run(b, 40, FAR);
    run(c, 40, FAR);
    expect(places(a)).toEqual(places(b));
    expect(places(a)).not.toEqual(places(c));
  });

  it("walks along the streets and stops at stops", () => {
    const crowd = createCrowd(terrain, router);
    const start = places(crowd);
    const seen = new Set<string>();
    run(crowd, 120, FAR, () =>
      crowd.people.forEach((p) => seen.add(`${p.id}:${p.animation}`)),
    );
    expect(places(crowd)).not.toEqual(start);
    for (const p of crowd.people) {
      expect(seen.has(`${p.id}:walk`)).toBe(true);
      expect(seen.has(`${p.id}:idle`)).toBe(true);
    }
  });

  it("never enters a solid object or the river", () => {
    const crowd = createCrowd(terrain, router);
    run(crowd, 300, TOWN.spawn, () => {
      for (const p of crowd.people) {
        expect(terrain.canStand(p)).toBe(true);
      }
    });
  });
});

describe("a townsperson without a route", () => {
  it("stands still when no route exists", () => {
    const lost = { route: (): null => null };
    const crowd = createCrowd(terrain, lost, CROWD_SEED, 2);
    const start = places(crowd);
    run(crowd, 20, FAR);
    expect(places(crowd)).toEqual(start);
    expect(crowd.people.every((p) => p.animation === "idle")).toBe(true);
  });
});

describe("waving", () => {
  // One townsperson that starts away from the player.
  function nearPlayer(): { crowd: Crowd; player: Point } {
    const crowd = createCrowd(terrain, router, CROWD_SEED, 1);
    const first = crowd.people[0]!;
    return { crowd, player: { x: first.x + WAVE_RANGE / 2, z: first.z } };
  }

  it("waves with a heart or a star when the player comes near", () => {
    const { crowd, player } = nearPlayer();
    const person = crowd.people[0]!;
    crowd.step(DT, player);
    expect(person.animation).toBe("wave");
    expect(EMOTES).toContain(person.emote);
    // The townsperson turns to the player.
    expect(Math.sin(person.heading)).toBeGreaterThan(0.9);
  });

  it("ends the wave and stays quiet until the cooldown ends", () => {
    const { crowd, player } = nearPlayer();
    const person = crowd.people[0]!;
    crowd.step(DT, player);
    run(crowd, WAVE_TIME + 0.2, player);
    expect(person.emote).toBeNull();
    expect(person.animation).not.toBe("wave");
    run(crowd, WAVE_COOLDOWN / 2, player);
    expect(person.emote).toBeNull();
  });

  it("waves again after the cooldown", () => {
    const { crowd, player } = nearPlayer();
    const person = crowd.people[0]!;
    crowd.step(DT, player);
    run(crowd, WAVE_TIME + WAVE_COOLDOWN, { x: 1e5, z: 1e5 });
    const back = { x: person.x + 1, z: person.z };
    run(crowd, 0.5, back);
    expect(person.emote).not.toBeNull();
  });

  it("does not wave at a player who is far away", () => {
    const crowd = createCrowd(terrain, router);
    run(crowd, 30, FAR, () => {
      for (const p of crowd.people) {
        expect(p.emote).toBeNull();
      }
    });
  });
});

describe("avoiding bodies", () => {
  // Two bodies overlap when their centres are closer than this.
  const BODIES = CHARACTER_RADIUS * 2;

  // The player stands still near a walker. The walker goes around.
  it("keeps the personal space around a player who stands in the way", () => {
    const crowd = createCrowd(terrain, router);
    const player = { ...TOWN.spawn };
    let closest = Infinity;
    run(crowd, 400, player, () => {
      for (const p of crowd.people) {
        closest = Math.min(closest, distance(p, player));
      }
    });
    expect(closest).toBeGreaterThan(BODIES);
  });

  // One seed can miss a meeting from the side. Use some more.
  it.each([0, 1, 2, 3, 4, 5])("keeps townspeople apart, seed + %i", (more) => {
    const crowd = createCrowd(terrain, router, CROWD_SEED + more);
    let closest = Infinity;
    run(crowd, 300, FAR, () => {
      crowd.people.forEach((a, i) => {
        for (const b of crowd.people.slice(i + 1)) {
          closest = Math.min(closest, distance(a, b));
        }
      });
    });
    expect(closest).toBeGreaterThan(BODIES);
  });
});
