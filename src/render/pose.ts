import type * as THREE from "three";
import {
  bounceOf,
  breathOf,
  limbPose,
  type Gait,
  type LimbPose,
} from "../logic/gait";
import { HIP_HEIGHT, SOLE_CENTER, SOLE_REACH } from "../outfit";

// The shoe rolls from the heel to the toe. Keep that point on the ground
// while the hip goes up and down. The leg and the sole form a right triangle.
function placeLeg(limb: THREE.Object3D, pose: LimbPose, hip: number): void {
  const edge = SOLE_CENTER + (pose.travel > 0 ? -SOLE_REACH : SOLE_REACH);
  const z = pose.travel + edge;
  const height = hip - pose.lift;
  const length = Math.sqrt(height * height + z * z - edge * edge);
  limb.scale.y = length / HIP_HEIGHT;
  limb.rotation.x = Math.atan2(edge, length) - Math.atan2(z, height);
}

// Puts a character in the pose of its walk cycle. The ground is at this height.
// A positive x rotation moves a hanging limb to the back.
export function applyGait(
  character: THREE.Object3D,
  gait: Gait,
  ground = 0,
): void {
  const bounce = bounceOf(gait);
  character.position.y = ground + bounce;
  character.scale.y = breathOf(gait);
  const hip = HIP_HEIGHT + bounce / character.scale.y;
  // A new outfit brings new limbs. Find them again for each pose.
  for (const limb of character.getObjectByName("outfit")!.children) {
    const { side, leg } = limb.userData as { side?: number; leg?: number };
    if (side !== undefined) {
      limb.rotation.x = -limbPose(gait, side).arm;
    }
    if (leg !== undefined) {
      placeLeg(limb, limbPose(gait, leg), hip);
    }
  }
}
