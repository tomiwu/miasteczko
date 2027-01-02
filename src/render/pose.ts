import type * as THREE from "three";
import { bounceOf, breathOf, limbPose, type Gait } from "../logic/gait";
import { HIP_HEIGHT } from "../outfit";

// Puts a character in the pose of its walk cycle. The ground is at this height.
// A positive x rotation moves a hanging limb to the back.
export function applyGait(
  character: THREE.Object3D,
  gait: Gait,
  ground = 0,
): void {
  character.position.y = ground + bounceOf(gait);
  character.scale.y = breathOf(gait);
  // A new outfit brings new limbs. Find them again for each pose.
  for (const limb of character.getObjectByName("outfit")!.children) {
    const { side, leg } = limb.userData as { side?: number; leg?: number };
    if (side !== undefined) {
      limb.rotation.x = -limbPose(gait, side).arm;
    }
    if (leg !== undefined) {
      const pose = limbPose(gait, leg);
      limb.rotation.x = -pose.leg;
      limb.position.y = HIP_HEIGHT + pose.lift;
    }
  }
}
