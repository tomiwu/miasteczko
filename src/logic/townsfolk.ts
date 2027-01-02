import {
  EYES,
  HAIR_COLORS,
  HAIR_STYLES,
  NAMES,
  SHOP_OUTFITS,
  SKIN_TONES,
  type Look,
} from "../choices";
import {
  distance,
  sidePoint,
  type Box,
  type Point,
  type Side,
} from "./geometry";
import type { Animation, OtherCharacter } from "./otherCharacter";
import { EMOTES } from "./otherCharacter";
import type { Router } from "./path";
import { createRandom, oneOf, type Random } from "./random";
import { buildShops } from "./shops";
import type { Terrain } from "./terrain";
import { CHARACTER_RADIUS } from "./townMap";
import { stepWalker, type Walker } from "./walker";

// A fixed seed gives the same crowd and the same walks in each test run.
export const CROWD_SEED = 64;
export const CROWD_SIZE = 10;
export const STROLL_SPEED = 2.6;
// A townsperson waves when the player comes this near.
export const WAVE_RANGE = 5;
export const WAVE_TIME = 3;
export const WAVE_COOLDOWN = 20;
// A townsperson keeps this far from the player and from other townspeople.
const PERSONAL_SPACE = CHARACTER_RADIUS * 2 + 0.3;
// Two bodies this close almost touch. Only a step away is free then.
const TOUCH = CHARACTER_RADIUS * 2 + 0.1;
// Townspeople stay near the market square, where the player plays.
const TOWN_RADIUS = 45;
const SPAWN_CLEAR = 6;
const SHOP_PAUSE = 5;
const BENCH_PAUSE = 8;
const BENCH_GAP = 0.6;
const SIDESTEP = 1.3;
const BLOCK_LIMIT = 3;
const STILL = { forward: 0, turn: 0 };
const SIDES: readonly Side[] = ["N", "S", "E", "W"];

export interface Stop {
  readonly point: Point;
  // The seconds to wait after arrival.
  readonly pause: number;
}

// Street points at fixed fractions of each street. They are the walk waypoints.
function streetPoints(box: Box): Point[] {
  return [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75].map((f) => ({
    x: box.x + Math.cos(box.a) * box.hu * f,
    z: box.z + Math.sin(box.a) * box.hu * f,
  }));
}

function benchStops(terrain: Terrain): Stop[] {
  return terrain.map.furniture
    .filter((item) => item.kind === "bench")
    .flatMap((item) => {
      const sides = SIDES.map((s) => sidePoint(item.box, s, BENCH_GAP));
      // Use the first side with room. A bench with no room gives no stop.
      return sides
        .filter((p) => terrain.canStand(p))
        .slice(0, 1)
        .map((point) => ({ point, pause: BENCH_PAUSE }));
    });
}

// Streets, shop doors and benches where a townsperson can stand.
export function buildStops(terrain: Terrain): Stop[] {
  const { map } = terrain;
  const doors = buildShops(map).map((s) => ({
    point: s.exit,
    pause: SHOP_PAUSE,
  }));
  const streets = map.streets
    .flatMap((s) => streetPoints(s.box))
    .map((point) => ({ point, pause: 0 }));
  return [...doors, ...benchStops(terrain), ...streets].filter(
    (stop) =>
      terrain.canStand(stop.point) &&
      distance(stop.point, map.spawn) < TOWN_RADIUS,
  );
}

// An invented look. It uses the same options as the player.
function randomLook(random: Random): Look {
  return {
    name: oneOf(random, NAMES).id,
    skin: oneOf(random, SKIN_TONES).id,
    eyes: oneOf(random, EYES).id,
    hairStyle: oneOf(random, HAIR_STYLES).id,
    hairColor: oneOf(random, HAIR_COLORS).id,
    outfit: oneOf(random, SHOP_OUTFITS).id,
  };
}

interface Townsperson {
  readonly entity: OtherCharacter;
  readonly walker: Walker;
  // Seconds to stand still.
  wait: number;
  // The pause after the current route ends.
  pause: number;
  // Seconds without progress.
  blocked: number;
  cooldown: number;
  // Seconds left in the wave.
  waving: number;
}

interface Context {
  readonly terrain: Terrain;
  readonly router: Router;
  readonly random: Random;
  readonly stops: readonly Stop[];
  readonly folk: readonly Townsperson[];
}

export interface Crowd {
  readonly people: readonly OtherCharacter[];
  step(dt: number, player: Point): void;
}

function show(p: Townsperson, animation: Animation): void {
  const { entity, walker } = p;
  entity.x = walker.x;
  entity.z = walker.z;
  entity.heading = walker.heading;
  entity.animation = animation;
}

function face(p: Townsperson, target: Point): void {
  p.walker.heading = Math.atan2(target.x - p.walker.x, target.z - p.walker.z);
}

function keepWaving(p: Townsperson, dt: number, player: Point): void {
  p.waving -= dt;
  face(p, player);
  p.entity.emote = p.waving > 0 ? p.entity.emote : null;
  show(p, p.waving > 0 ? "wave" : "idle");
}

function startWave(ctx: Context, p: Townsperson, player: Point): void {
  p.waving = WAVE_TIME;
  p.cooldown = WAVE_COOLDOWN;
  p.entity.emote = oneOf(ctx.random, EMOTES);
  keepWaving(p, 0, player);
}

// True if a body is close and in front of the townsperson on its way.
function inTheWay(p: Townsperson, other: Point): boolean {
  const { walker } = p;
  const next = walker.route[0] as Point;
  const gap = distance(walker, other);
  const ahead =
    (other.x - walker.x) * (next.x - walker.x) +
    (other.z - walker.z) * (next.z - walker.z);
  const cone = gap < TOUCH ? 0 : 0.3;
  return gap < PERSONAL_SPACE && ahead > cone * gap * distance(walker, next);
}

// Walks around a body. The side step is a new first waypoint.
function sidestep(ctx: Context, p: Townsperson): void {
  const { walker } = p;
  const next = walker.route[0] as Point;
  const length = Math.max(distance(walker, next), 1e-6);
  const sign = ctx.random() < 0.5 ? 1 : -1;
  const options = [sign, -sign].map((s) => ({
    x: walker.x - ((next.z - walker.z) / length) * SIDESTEP * s,
    z: walker.z + ((next.x - walker.x) / length) * SIDESTEP * s,
  }));
  const side = options.find(
    (o) => ctx.terrain.canStand(o) && ctx.terrain.clearOfSolids(walker, o),
  );
  if (side) {
    walker.route.unshift(side);
  }
}

function giveUp(p: Townsperson): void {
  p.walker.route = [];
  p.blocked = 0;
  p.pause = 0;
  p.wait = 1;
}

function hold(ctx: Context, p: Townsperson, dt: number): void {
  if (p.blocked === 0) {
    sidestep(ctx, p);
  }
  p.blocked += dt;
  show(p, "idle");
}

function plan(ctx: Context, p: Townsperson): void {
  const stop = oneOf(ctx.random, ctx.stops);
  const route = ctx.router.route(p.walker, stop.point) ?? [];
  p.walker.route = route;
  p.pause = stop.pause;
  p.wait = route.length === 0 ? 1 : 0;
}

function walk(ctx: Context, p: Townsperson, dt: number, player: Point): void {
  const { walker } = p;
  const bodies = [
    player,
    ...ctx.folk.filter((q) => q !== p).map((q) => q.walker),
  ];
  if (bodies.some((body) => inTheWay(p, body))) {
    hold(ctx, p, dt);
  } else {
    const from = { x: walker.x, z: walker.z };
    stepWalker(ctx.terrain, walker, STILL, dt, STROLL_SPEED);
    const stuck = distance(from, walker) < dt * STROLL_SPEED * 0.2;
    p.blocked = stuck ? p.blocked + dt : 0;
    p.wait = walker.route.length === 0 ? p.pause : 0;
    show(p, "walk");
  }
  if (p.blocked > BLOCK_LIMIT) {
    giveUp(p);
  }
}

function move(ctx: Context, p: Townsperson, dt: number, player: Point) {
  if (p.wait > 0) {
    p.wait -= dt;
    show(p, "idle");
  } else if (p.walker.route.length === 0) {
    plan(ctx, p);
  } else {
    walk(ctx, p, dt, player);
  }
}

function stepPerson(ctx: Context, p: Townsperson, dt: number, player: Point) {
  p.cooldown = Math.max(0, p.cooldown - dt);
  if (p.waving > 0) {
    keepWaving(p, dt, player);
  } else if (p.cooldown === 0 && distance(p.walker, player) < WAVE_RANGE) {
    startWave(ctx, p, player);
  } else {
    move(ctx, p, dt, player);
  }
}

function spawn(random: Random, index: number, stop: Stop): Townsperson {
  const walker: Walker = {
    x: stop.point.x,
    z: stop.point.z,
    heading: 0,
    route: [],
  };
  walker.heading = random() * Math.PI * 2;
  const entity: OtherCharacter = {
    id: `townsperson-${index}`,
    x: walker.x,
    z: walker.z,
    heading: walker.heading,
    look: randomLook(random),
    animation: "idle",
    emote: null,
  };
  // A start wait keeps the first routes on different frames.
  return {
    entity,
    walker,
    wait: random() * 3,
    pause: 0,
    blocked: 0,
    cooldown: 0,
    waving: 0,
  };
}

// Stops in a seeded random order.
function shuffled(random: Random, stops: readonly Stop[]): Stop[] {
  return stops
    .map((stop) => ({ stop, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map((entry) => entry.stop);
}

// Builds the crowd. A townsperson starts on a stop away from the player start.
export function createCrowd(
  terrain: Terrain,
  router: Router,
  seed = CROWD_SEED,
  count = CROWD_SIZE,
): Crowd {
  const random = createRandom(seed);
  const stops = buildStops(terrain);
  const starts = shuffled(
    random,
    stops.filter((s) => distance(s.point, terrain.map.spawn) > SPAWN_CLEAR),
  ).slice(0, count);
  const folk = starts.map((stop, i) => spawn(random, i, stop));
  const ctx: Context = { terrain, router, random, stops, folk };
  return {
    people: folk.map((p) => p.entity),
    step(dt, player): void {
      for (const p of folk) {
        stepPerson(ctx, p, dt, player);
      }
    },
  };
}
