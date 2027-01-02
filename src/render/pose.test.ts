import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createCharacter } from "../character";
import { DEFAULT_LOOK, SHOP_OUTFITS } from "../choices";
import { createGait, stepGait } from "../logic/gait";
import { STROLL_SPEED } from "../logic/townsfolk";
import { WALK_SPEED } from "../logic/walker";
import { HIP_HEIGHT, SOLE_CENTER, SOLE_REACH } from "../outfit";
import { mergeFigure } from "./mergeFigure";
import { applyGait } from "./pose";

const still = createGait();
// The left foot moves to the front and is in front of the body.
const walking = { phase: Math.PI * 1.25, swing: 0.5, breath: 0 };

function limb(root: THREE.Object3D, mark: string, side: number): THREE.Box3 {
  root.updateMatrixWorld(true);
  const found = root
    .getObjectByName("outfit")!
    .children.find((c) => c.userData[mark] === side)!;
  return new THREE.Box3().setFromObject(found);
}

describe("applyGait", () => {
  it.each([STROLL_SPEED, WALK_SPEED, -WALK_SPEED])(
    "keeps the shoe from sliding during a step at speed %d",
    (speed) => {
      const model = createCharacter();
      if (speed === STROLL_SPEED) mergeFigure(model);
      const leg = model
        .getObjectByName("outfit")!
        .children.find((part) => part.userData["leg"] === -1)!;
      const gait = createGait();
      stepGait(gait, 1, speed);
      // Sample the half cycle in which the left shoe touches the ground.
      const dt = Math.PI / Math.abs(gait.phase) / 8;
      gait.phase = -Math.sign(speed) * (Math.PI / 2);
      for (let i = -4; i <= 4; i++) {
        model.position.z = i * dt * speed;
        applyGait(model, gait);
        const edge = SOLE_CENTER + Math.sign(model.position.z) * SOLE_REACH;
        const contact = leg.localToWorld(
          new THREE.Vector3(0, -HIP_HEIGHT, edge),
        );
        expect(contact.z).toBeCloseTo(edge, 2);
        expect(contact.y).toBeCloseTo(0, 2);
        stepGait(gait, dt, speed);
      }
    },
  );

  it.each(SHOP_OUTFITS)("swings both legs of the $id outfit", ({ id }) => {
    for (const merge of [false, true]) {
      const model = createCharacter({ ...DEFAULT_LOOK, outfit: id });
      const before = new THREE.Box3().setFromObject(model);
      if (merge) mergeFigure(model);
      applyGait(model, still);
      const after = new THREE.Box3().setFromObject(model);
      expect(after.min.distanceTo(before.min)).toBeLessThan(0.02);
      const rest = limb(model, "leg", 1);
      expect(rest.min.y).toBeCloseTo(0, 1);
      // All the leg parts hang below the shirt, so the swing moves them all.
      expect(rest.max.y).toBeLessThan(0.7);

      applyGait(model, walking);
      const left = limb(model, "leg", -1);
      const right = limb(model, "leg", 1);
      expect(left.max.z).toBeGreaterThan(rest.max.z + 0.2);
      expect(right.min.z).toBeLessThan(rest.min.z - 0.2);
      // No foot goes under the street.
      expect(Math.min(left.min.y, right.min.y)).toBeGreaterThan(-0.05);
      const arms = [-1, 1].map((side) => limb(model, "side", side));
      expect(arms[1]!.max.z).toBeGreaterThan(arms[0]!.max.z + 0.1);
    }
  });

  it("puts the body on the ground height and adds the bounce", () => {
    const model = createCharacter();
    applyGait(model, still, 0.5);
    expect(model.position.y).toBe(0.5);
    applyGait(model, walking, 0.5);
    expect(model.position.y).toBeGreaterThan(0.53);
  });

  it("shows the breath in the height of the body", () => {
    const model = createCharacter();
    applyGait(model, { ...still, breath: Math.PI / 2 });
    expect(model.scale.y).toBeGreaterThan(1);
  });
});
