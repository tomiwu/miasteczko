import * as THREE from "three";
import {
  DEFAULT_LOOK,
  EYES,
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  pick,
  type Look,
} from "./choices";
import { buildFace, setEyes } from "./face";
import { buildHair, setHair } from "./hair";
import { setOutfit } from "./outfit";

function setSkin(character: THREE.Group, color: number): void {
  character.traverse((node) => {
    if (node instanceof THREE.Mesh && node.userData["skin"]) {
      (node.material as THREE.MeshToonMaterial).color.setHex(color);
    }
  });
}

// Apply the skin tone after the outfit. Short sleeves show the arms.
export function applyLook(character: THREE.Group, look: Look): void {
  setOutfit(character, look.outfit);
  setSkin(character, pick(SKIN_TONES, look.skin).color);
  setEyes(character, pick(EYES, look.eyes).id);
  setHair(
    character,
    pick(HAIR_STYLES, look.hairStyle).id,
    pick(HAIR_COLORS, look.hairColor).color,
  );
}

// Builds one chibi character from original low-poly shapes.
// The front faces +z. It stands on y = 0.
export function createCharacter(look: Look = DEFAULT_LOOK): THREE.Group {
  const character = new THREE.Group();
  character.name = "character";
  const face = buildFace();
  const hair = buildHair();
  face.position.y = hair.position.y = 0.05;
  character.add(face, hair);
  applyLook(character, look);
  return character;
}
