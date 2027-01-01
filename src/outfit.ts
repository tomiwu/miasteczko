import * as THREE from "three";
import { OUTFITS, pick } from "./choices";
import { disposeTree, part, type Vec3 } from "./parts";

const WHITE = 0xfffaf3;
const DENIM = 0x5278ac;
const GOLD = 0xffce68;

function tube(
  color: number,
  top: number,
  bottom: number,
  height: number,
  y: number,
  x = 0,
) {
  return part(new THREE.CylinderGeometry(top, bottom, height, 8), color, [
    x,
    y,
    0,
  ]);
}

function patch(color: number, size: Vec3, center: Vec3) {
  return part(new THREE.BoxGeometry(...size), color, center);
}

function sleeve(side: number, color: number, short: boolean) {
  const arm = new THREE.Group();
  arm.position.set(side * 0.225, 1.1, 0);
  arm.rotation.z = side * 0.42;
  const hand = part(new THREE.SphereGeometry(0.066, 8, 5), WHITE, [0, -0.5, 0]);
  hand.userData["skin"] = true;
  arm.add(hand);
  if (short) {
    const skin = tube(WHITE, 0.07, 0.053, 0.36, -0.31);
    skin.userData["skin"] = true;
    arm.add(skin, tube(color, 0.09, 0.12, 0.2, -0.08));
  } else {
    arm.add(
      tube(color, 0.09, 0.116, 0.43, -0.195),
      tube(color, 0.094, 0.09, 0.06, -0.44),
    );
  }
  return arm;
}

function base(top: number, shoes = WHITE, short = false) {
  const suit = new THREE.Group();
  const shirt = tube(top, 0.25, 0.29, 0.51, 0.88);
  shirt.scale.z = 0.74;
  suit.add(shirt);
  for (const side of [-1, 1]) {
    const x = side * 0.145;
    const shoe = tube(shoes, 0.098, 0.122, 0.11, 0.085, x);
    const sole = tube(WHITE, 0.124, 0.124, 0.03, 0.015, x);
    for (const piece of [shoe, sole]) {
      piece.scale.z = 1.5;
      piece.position.z = 0.04;
    }
    suit.add(sleeve(side, top, short), shoe, sole);
  }
  return suit;
}

function jeans(suit: THREE.Group, color: number, cuff: number, waist: number) {
  for (const x of [-0.145, 0.145]) {
    suit.add(
      tube(color, 0.139, 0.11, 0.51, 0.395, x),
      tube(cuff, 0.128, 0.128, 0.072, 0.19, x),
    );
  }
  const band = tube(waist, 0.3, 0.3, 0.08, 0.63);
  band.scale.z = 0.75;
  suit.add(band);
}

function sweater() {
  const suit = base(0xc4a3ed);
  jeans(suit, 0x91b5e7, 0xb3cdf5, 0xab8bd4);
  return suit;
}

function sports() {
  const suit = base(0x87dfc0);
  const zip = patch(0x459d8d, [0.018, 0.5, 0.014], [0, 0.88, 0.202]);
  zip.rotation.x = -0.058;
  suit.add(zip);
  for (const x of [-0.145, 0.145]) {
    suit.add(
      tube(0x9d80c9, 0.096, 0.078, 0.32, 0.29, x),
      tube(0x7759a3, 0.14, 0.144, 0.27, 0.53, x),
      patch(WHITE, [0.022, 0.266, 0.029], [x * 1.7, 0.53, 0.1]),
    );
  }
  return suit;
}

function dress() {
  const peach = 0xffac98;
  const suit = base(peach, 0x925e4d, true);
  const skirt = tube(peach, 0.274, 0.41, 0.46, 0.61);
  skirt.scale.z = 0.8;
  suit.add(skirt);
  for (const x of [-0.145, 0.145]) {
    suit.add(tube(WHITE, 0.098, 0.07, 0.35, 0.3, x));
  }
  return suit;
}

function overalls() {
  const suit = base(0xffda79, 0xfa98b3);
  jeans(suit, DENIM, 0x92acd3, DENIM);
  suit.add(patch(DENIM, [0.36, 0.29, 0.434], [0, 0.805, 0]));
  suit.add(patch(0x7195c5, [0.17, 0.12, 0.02], [0, 0.82, 0.22]));
  for (const x of [-0.14, 0.14]) {
    suit.add(
      patch(DENIM, [0.064, 0.24, 0.37], [x, 1.02, 0]),
      part(new THREE.SphereGeometry(0.029, 6, 4), GOLD, [x, 0.916, 0.22]),
    );
  }
  return suit;
}

const styles = { sweater, sports, dress, overalls };

export function setOutfit(character: THREE.Group, id: string): void {
  const style = pick(OUTFITS, id).id;
  const old = character.getObjectByName("outfit");
  if (old?.userData["style"] === style) return;
  if (old) {
    character.remove(old);
    disposeTree(old);
  }
  const suit = styles[style]();
  suit.name = "outfit";
  suit.userData["style"] = style;
  character.add(suit);
}
