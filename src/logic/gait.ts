import { distance, type Point } from "./geometry";

// A faster walk has quicker and longer steps. Both grow with the square root of
// the speed. Together they move the foot on the ground at the walk speed.
const CADENCE = 5.5;
const STRIDE = 0.28;
// The swing starts and stops at this rate, in radians per second.
const EASE = 5;
const ARM_SHARE = 0.85;
const BOUNCE = 0.12;
const LIFT = 0.13;
const BREATH_RATE = 2.4;
const BREATH = 0.012;

// The walk cycle of one character. Only game time and speed change it.
export interface Gait {
  // The angle in the walk cycle. One full turn is two steps.
  phase: number;
  // The largest leg angle. It is zero when the character stands.
  swing: number;
  // The angle in the breath cycle.
  breath: number;
}

// The pose of one side of the body. A positive angle is to the front.
export interface LimbPose {
  leg: number;
  arm: number;
  // The height of the foot above the ground.
  lift: number;
}

export function createGait(breath = 0): Gait {
  return { phase: 0, swing: 0, breath };
}

// Returns the speed of a move. It is negative when the character walks back.
// A character that pushes against a wall has no speed.
export function moveSpeed(
  from: Point,
  to: Point,
  heading: number,
  dt: number,
): number {
  if (dt <= 0) {
    return 0;
  }
  const ahead =
    (to.x - from.x) * Math.sin(heading) + (to.z - from.z) * Math.cos(heading);
  return ((ahead < 0 ? -1 : 1) * distance(from, to)) / dt;
}

// Advances the cycle by game time. The frame rate does not change the result.
export function stepGait(gait: Gait, dt: number, speed: number): void {
  const pace = Math.sqrt(Math.abs(speed));
  gait.phase += Math.sign(speed) * pace * CADENCE * dt;
  const change = pace * STRIDE - gait.swing;
  gait.swing += Math.max(-EASE * dt, Math.min(EASE * dt, change));
  gait.breath += BREATH_RATE * dt;
}

// The side is -1 or 1. The arm swings against the leg of the same side.
// The foot is above the ground while the leg moves to the front.
export function limbPose(gait: Gait, side: number): LimbPose {
  const leg = gait.swing * Math.sin(gait.phase) * side;
  return {
    leg,
    arm: -leg * ARM_SHARE,
    lift: gait.swing * LIFT * Math.max(0, Math.cos(gait.phase) * side),
  };
}

// The height of the body above the ground. It goes up once for each step.
export function bounceOf(gait: Gait): number {
  return gait.swing * BOUNCE * Math.abs(Math.sin(gait.phase));
}

// The vertical scale of the body. It shows the breath.
export function breathOf(gait: Gait): number {
  return 1 + BREATH * Math.sin(gait.breath);
}
