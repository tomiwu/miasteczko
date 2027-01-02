import { distance, type Point } from "./geometry";
import type { Router } from "./path";
import type { Terrain } from "./terrain";

export const WALK_SPEED = 8;
export const TURN_SPEED = 2.6;
const ROUTE_TURN_SPEED = 9;

// The character on the map. The facing vector is (sin heading, cos heading).
export interface Walker {
  x: number;
  z: number;
  heading: number;
  route: Point[];
}

// Arrow keys: forward moves ahead (1) or back (-1). turn is left (1) or right (-1).
export interface Controls {
  forward: number;
  turn: number;
}

export function createWalker(terrain: Terrain): Walker {
  const { spawn, spawnHeading } = terrain.map;
  return { x: spawn.x, z: spawn.z, heading: spawnHeading, route: [] };
}

// Returns the angle difference from one heading to another, from -PI to PI.
export function angleDelta(from: number, to: number): number {
  const turn = (to - from) % (2 * Math.PI);
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

// Moves by (dx, dz). If a wall blocks it, the character slides along the wall.
function tryMove(
  terrain: Terrain,
  walker: Walker,
  dx: number,
  dz: number,
): void {
  const options: Point[] = [
    { x: walker.x + dx, z: walker.z + dz },
    { x: walker.x + dx, z: walker.z },
    { x: walker.x, z: walker.z + dz },
  ];
  const target = options.find((p) => terrain.canStand(p));
  if (target) {
    walker.x = target.x;
    walker.z = target.z;
  }
}

function stepKeys(
  terrain: Terrain,
  walker: Walker,
  controls: Controls,
  dt: number,
): void {
  walker.heading += controls.turn * TURN_SPEED * dt;
  const length = controls.forward * WALK_SPEED * dt;
  tryMove(
    terrain,
    walker,
    Math.sin(walker.heading) * length,
    Math.cos(walker.heading) * length,
  );
}

function stepRoute(
  terrain: Terrain,
  walker: Walker,
  dt: number,
  speed: number,
): void {
  const goal = walker.route[0] as Point;
  const remaining = Math.max(distance(walker, goal), 1e-6);
  const length = Math.min(remaining, speed * dt);
  const dx = goal.x - walker.x;
  const dz = goal.z - walker.z;
  const wanted = Math.atan2(dx, dz);
  const turn = angleDelta(walker.heading, wanted);
  walker.heading += turn * Math.min(1, ROUTE_TURN_SPEED * dt);
  tryMove(
    terrain,
    walker,
    (dx / remaining) * length,
    (dz / remaining) * length,
  );
  // Reach the corner before the next turn. A short cut can hit a wall.
  if (distance(walker, goal) < 1e-6) {
    walker.route.shift();
  }
}

export function isWalking(walker: Walker, controls: Controls): boolean {
  return walker.route.length > 0 || controls.forward !== 0;
}

// Advances the walker. A key press cancels a click route.
// A route walk uses the given speed. A townsperson walks slower than the player.
export function stepWalker(
  terrain: Terrain,
  walker: Walker,
  controls: Controls,
  dt: number,
  speed = WALK_SPEED,
): void {
  if (controls.forward !== 0 || controls.turn !== 0) {
    walker.route = [];
    stepKeys(terrain, walker, controls, dt);
  } else if (walker.route.length > 0) {
    stepRoute(terrain, walker, dt, speed);
  }
}

// Sets a route to a clicked point. The route ends on ground, never in the river.
export function walkTo(router: Router, walker: Walker, target: Point): boolean {
  const route = router.route(walker, target);
  walker.route = route ?? [];
  return route !== null;
}
