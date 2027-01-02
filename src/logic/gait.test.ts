import { describe, expect, it } from "vitest";
import {
  bounceOf,
  breathOf,
  createGait,
  limbPose,
  moveSpeed,
  stepGait,
  type Gait,
} from "./gait";
import { STROLL_SPEED } from "./townsfolk";
import { WALK_SPEED } from "./walker";

function play(
  fps: number,
  seconds: number,
  speed: number,
  gait = createGait(),
) {
  for (let i = 0; i < Math.round(fps * seconds); i += 1) {
    stepGait(gait, 1 / fps, speed);
  }
  return gait;
}

// A gait in the middle of a walk, at a fixed phase.
function at(phase: number): Gait {
  return { phase, swing: 0.8, breath: 0 };
}

describe("walk cycle phase", () => {
  it.each([10, 24, 144])("is the same at 60 and at %i frames", (fps) => {
    const expected = play(60, 2, WALK_SPEED);
    play(60, 1, 0, expected);
    const gait = play(fps, 2, WALK_SPEED);
    play(fps, 1, 0, gait);
    expect(gait.phase).toBeCloseTo(expected.phase, 6);
    expect(gait.swing).toBeCloseTo(expected.swing, 6);
    expect(gait.breath).toBeCloseTo(expected.breath, 6);
  });

  it("does not change without game time", () => {
    const gait = play(60, 1, WALK_SPEED);
    const before = { ...gait };
    stepGait(gait, 0, WALK_SPEED);
    expect(gait).toEqual(before);
  });

  it("steps faster at a higher speed and back for a walk back", () => {
    const stroll = play(60, 1, STROLL_SPEED);
    const fast = play(60, 1, WALK_SPEED);
    expect(stroll.phase).toBeGreaterThan(Math.PI);
    expect(fast.phase).toBeGreaterThan(stroll.phase * 1.5);
    expect(play(60, 1, -WALK_SPEED).phase).toBeCloseTo(-fast.phase);
  });

  it.each([STROLL_SPEED, WALK_SPEED])(
    "moves the standing foot with the ground at speed %d",
    (speed) => {
      const gait = play(60, 1, speed);
      gait.phase = 0;
      const before = limbPose(gait, 1).leg;
      stepGait(gait, 0.001, speed);
      const legLength = 0.6;
      const foot = ((limbPose(gait, 1).leg - before) / 0.001) * legLength;
      expect(foot / speed).toBeGreaterThan(0.8);
      expect(foot / speed).toBeLessThan(1.2);
    },
  );

  it("stops the swing soon after the character stops", () => {
    const gait = play(60, 1, WALK_SPEED);
    const { phase } = gait;
    play(60, 0.05, 0, gait);
    expect(gait.swing).toBeGreaterThan(0);
    play(60, 0.2, 0, gait);
    expect(gait.swing).toBe(0);
    expect(gait.phase).toBe(phase);
  });
});

describe("walk pose", () => {
  it("moves the legs apart and each arm against its leg", () => {
    const [left, right] = [-1, 1].map((s) => limbPose(at(Math.PI / 2), s));
    expect(right!.leg).toBeCloseTo(0.8);
    expect(left!.leg).toBeCloseTo(-0.8);
    expect(right!.arm).toBeLessThan(0);
    expect(left!.arm).toBeGreaterThan(0);
  });

  it("lifts only the foot that moves to the front", () => {
    for (const phase of [0.3, 2, 4, 6]) {
      for (const side of [-1, 1]) {
        const now = limbPose(at(phase), side);
        const next = limbPose(at(phase + 0.01), side);
        expect(now.lift > 0).toBe(next.leg > now.leg);
      }
    }
  });

  it("bounces once for each step", () => {
    expect(bounceOf(at(0))).toBe(0);
    expect(bounceOf(at(Math.PI / 2))).toBeGreaterThan(0.03);
    expect(bounceOf(at(1))).toBeCloseTo(bounceOf(at(1 + Math.PI)));
  });

  it("breathes a little when the character stands", () => {
    const gait = createGait();
    const sizes: number[] = [];
    for (let i = 0; i < 180; i += 1) {
      stepGait(gait, 1 / 60, 0);
      expect(Math.abs(limbPose(gait, 1).leg)).toBe(0);
      expect(bounceOf(gait)).toBe(0);
      sizes.push(breathOf(gait));
    }
    const range = Math.max(...sizes) - Math.min(...sizes);
    expect(range).toBeGreaterThan(0.01);
    expect(range).toBeLessThan(0.04);
  });
});

describe("moveSpeed", () => {
  const origin = { x: 0, z: 0 };

  it("gives the distance for each second, with a sign for the direction", () => {
    expect(moveSpeed(origin, { x: 0, z: 2 }, 0, 0.5)).toBe(4);
    expect(moveSpeed(origin, { x: 0, z: -2 }, 0, 0.5)).toBe(-4);
    expect(moveSpeed(origin, { x: 3, z: 0 }, Math.PI / 2, 1)).toBe(3);
  });

  it("is zero without a move or without time", () => {
    expect(moveSpeed(origin, origin, 1, 0.1)).toBe(0);
    expect(moveSpeed(origin, { x: 9, z: 9 }, 1, 0)).toBe(0);
  });
});
