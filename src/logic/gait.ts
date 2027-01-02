import { distance, type Point } from "./geometry";

// In half a cycle, the foot goes from +swing to -swing at the walk speed.
// Both the step length and the step rate grow with the square root of speed.
const STRIDE = 0.18;
const CADENCE = Math.PI / (2 * STRIDE);
const EASE = 3;
const ARM_SHARE = 1.3;
const BOUNCE = 0.13;
const LIFT = 0.2;
const BREATH_RATE = 2.4;
const BREATH = 0.012;

// The walk cycle of one character. Only game time and speed change it.
export interface Gait {
  // The angle in the walk cycle. One full turn is two steps.
  phase: number;
  // Half the step length. It is zero when the character stands.
  swing: number;
  // The angle in the breath cycle.
  breath: number;
}

// The pose of one side of the body. Positive values are to the front.
export interface LimbPose {
  travel: number;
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
  const swing = Math.sin(gait.phase) * side;
  const lift = Math.cos(gait.phase) * side;
  // The foot moves at a constant speed on the ground and in an arc in the air.
  const travel = lift > 0 ? swing : (2 / Math.PI) * Math.asin(swing);
  return {
    travel: gait.swing * travel,
    arm: -gait.swing * swing * ARM_SHARE,
    lift: gait.swing * LIFT * Math.max(0, lift),
  };
}

// The height of the body above the ground. It goes up once for each step.
export function bounceOf(gait: Gait): number {
  return gait.swing * BOUNCE * Math.cos(gait.phase) ** 2;
}

// The vertical scale of the body. It shows the breath.
export function breathOf(gait: Gait): number {
  return 1 + BREATH * Math.sin(gait.breath);
}
