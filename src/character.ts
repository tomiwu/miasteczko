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
import { buildHair, setHair } from "./hair";
import { ball, disposeTree, part, type Vec3 } from "./parts";

// Pastel colors for the parts that the player cannot change.
const COLOR = {
  outfit: 0xfff0a0,
  outfitTrim: 0xffe27a,
  shoe: 0xffe27a,
  sole: 0xffffff,
  eye: 0x6a4c93,
  eyeLine: 0x4a2f6b,
  eyeLight: 0xffffff,
  blush: 0xffb0b8,
  mouth: 0xc9667a,
} as const;

// A skin part changes its color with the skin tone.
function skinPart(
  geometry: THREE.BufferGeometry,
  position: Vec3,
  scale: Vec3 = [1, 1, 1],
): THREE.Mesh {
  const mesh = part(geometry, SKIN_TONES[0].color, position, scale);
  mesh.userData["skin"] = true;
  return mesh;
}

function buildHead(): THREE.Group {
  const head = new THREE.Group();
  const skull = skinPart(ball(0.5), [0, 1.58, 0], [1, 0.92, 0.95]);
  skull.name = "head";
  head.add(skull);
  head.add(
    skinPart(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 8), [0, 1.16, 0]),
  );
  return head;
}

// Each eye style returns the pieces of one eye. The first piece is the eye.
type Pieces = readonly [THREE.Mesh, ...THREE.Mesh[]];
type EyeStyle = (side: number) => Pieces;

function roundEye(side: number): Pieces {
  return [
    part(ball(0.085), COLOR.eye, [side * 0.18, 1.52, 0.43], [1, 1.35, 0.4]),
    part(ball(0.03), COLOR.eyeLight, [side * 0.18 + 0.03, 1.57, 0.455]),
  ];
}

// A larger eye with a big and a small highlight.
function sparkleEye(side: number): Pieces {
  return [
    part(ball(0.105), COLOR.eye, [side * 0.18, 1.51, 0.43], [1, 1.3, 0.4]),
    part(ball(0.04), COLOR.eyeLight, [side * 0.18 + 0.035, 1.57, 0.455]),
    part(ball(0.02), COLOR.eyeLight, [side * 0.18 - 0.035, 1.46, 0.455]),
  ];
}

// A closed eye that smiles. It is a thin arc.
function happyEye(side: number): Pieces {
  return [
    part(new THREE.TorusGeometry(0.075, 0.02, 5, 8, Math.PI), COLOR.eyeLine, [
      side * 0.18,
      1.49,
      0.44,
    ]),
  ];
}

function eyeStyle(id: string): EyeStyle {
  switch (id) {
    case "sparkle":
      return sparkleEye;
    case "happy":
      return happyEye;
    default:
      return roundEye;
  }
}

// Removes the old eye pieces and adds the pieces of the new style.
function fillEyes(eyes: THREE.Group, id: string): void {
  for (const old of [...eyes.children]) {
    eyes.remove(old);
    disposeTree(old);
  }
  eyes.userData["style"] = id;
  for (const side of [-1, 1]) {
    const [eye, ...extras] = eyeStyle(id)(side);
    eye.name = "eye";
    eyes.add(eye, ...extras);
  }
}

function buildEyes(id: string): THREE.Group {
  const eyes = new THREE.Group();
  eyes.name = "eyes";
  fillEyes(eyes, id);
  return eyes;
}

function buildFace(): THREE.Group {
  const face = new THREE.Group();
  face.add(buildEyes(DEFAULT_LOOK.eyes));
  for (const side of [-1, 1]) {
    const blush = part(
      ball(0.07),
      COLOR.blush,
      [side * 0.3, 1.42, 0.36],
      [1, 0.6, 0.3],
    );
    blush.name = "blush";
    blush.rotation.y = side * 0.7;
    face.add(blush);
  }
  const mouth = part(
    new THREE.TorusGeometry(0.05, 0.012, 5, 8, Math.PI),
    COLOR.mouth,
    [0, 1.44, 0.445],
  );
  mouth.rotation.z = Math.PI;
  face.add(mouth);
  return face;
}

function buildTorso(): THREE.Group {
  const torso = new THREE.Group();
  torso.add(
    part(
      new THREE.CylinderGeometry(0.3, 0.38, 0.6, 8),
      COLOR.outfit,
      [0, 0.93, 0],
    ),
  );
  torso.add(
    part(
      new THREE.TorusGeometry(0.11, 0.03, 5, 10),
      COLOR.outfitTrim,
      [0, 1.22, 0],
    ),
  );
  torso.children[1]?.rotation.set(Math.PI / 2, 0, 0);
  return torso;
}

function buildArms(): THREE.Group {
  const arms = new THREE.Group();
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.37, 1.16, 0);
    arm.rotation.z = side * 0.25;
    arm.add(
      part(
        new THREE.CylinderGeometry(0.09, 0.11, 0.42, 7),
        COLOR.outfit,
        [0, -0.2, 0],
      ),
    );
    arm.add(skinPart(ball(0.07), [0, -0.45, 0]));
    arms.add(arm);
  }
  return arms;
}

function buildLegs(): THREE.Group {
  const legs = new THREE.Group();
  for (const side of [-1, 1]) {
    legs.add(
      part(new THREE.CylinderGeometry(0.13, 0.14, 0.56, 7), COLOR.outfit, [
        side * 0.15,
        0.4,
        0,
      ]),
    );
    legs.add(
      part(new THREE.BoxGeometry(0.22, 0.12, 0.36), COLOR.shoe, [
        side * 0.15,
        0.08,
        0.05,
      ]),
    );
    legs.add(
      part(new THREE.BoxGeometry(0.23, 0.03, 0.37), COLOR.sole, [
        side * 0.15,
        0.015,
        0.05,
      ]),
    );
  }
  return legs;
}

function setSkin(character: THREE.Group, color: number): void {
  character.traverse((node) => {
    if (node instanceof THREE.Mesh && node.userData["skin"]) {
      (node.material as THREE.MeshToonMaterial).color.setHex(color);
    }
  });
}

function setEyes(character: THREE.Group, id: string): void {
  const eyes = character.getObjectByName("eyes") as THREE.Group;
  if (eyes.userData["style"] !== id) {
    fillEyes(eyes, id);
  }
}

// Changes the skin tone, the eyes and the hair at once.
// Other parts stay the same. An unknown ID gives the first option.
export function applyLook(character: THREE.Group, look: Look): void {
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
  character.add(
    buildHead(),
    buildFace(),
    buildHair(),
    buildTorso(),
    buildArms(),
    buildLegs(),
  );
  applyLook(character, look);
  return character;
}
