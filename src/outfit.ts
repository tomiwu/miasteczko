import * as THREE from "three";
import { OUTFITS, pick } from "./choices";
import { disposeTree, outlined, part, profile, type Vec3 } from "./parts";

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
  arm.position.set(side * 0.207, 1.068, 0);
  arm.rotation.z = side * 0.42;
  const hand = part(
    new THREE.SphereGeometry(0.061, 6, 4),
    WHITE,
    [0, -0.514, 0],
    [0.98, 1.46, 0.7],
  );
  const thumb = part(
    new THREE.SphereGeometry(0.029, 5, 3),
    WHITE,
    [-side * 0.055, -0.526, 0.015],
    [0.8, 1.68, 0.9],
  );
  hand.userData["skin"] = true;
  thumb.userData["skin"] = true;
  arm.add(hand, thumb);
  if (short) {
    const skin = tube(WHITE, 0.07, 0.053, 0.36, -0.31);
    skin.userData["skin"] = true;
    arm.add(outlined(skin), outlined(tube(color, 0.09, 0.12, 0.2, -0.08)));
  } else {
    const cloth = profile(
      [
        [0, 0.052, 0, 0.058, 0.068],
        [0, -0.005, 0, 0.102, 0.095],
        [0, -0.364, 0, 0.137, 0.122],
        [0, -0.412, 0, 0.102, 0.092],
      ],
      6,
    );
    arm.add(
      outlined(part(cloth, color, [0, 0, 0]), 1.04),
      tube(color, 0.094, 0.09, 0.06, -0.44),
    );
  }
  return arm;
}

function base(top: number, shoes = WHITE, short = false) {
  const suit = new THREE.Group();
  const shirt = profile(
    [
      [0, 1.15, 0, 0.132, 0.117],
      [0, 1.123, 0, 0.227, 0.186],
      [0, 0.714, 0, 0.306, 0.222],
      [0, 0.645, 0, 0.283, 0.21],
    ],
    8,
  );
  suit.add(outlined(part(shirt, top, [0, 0, 0])));
  for (const side of [-1, 1]) {
    const x = side * 0.145;
    const shoe = profile(
      [
        [0, 0.147, 0, 0.105, 0.119],
        [0, 0.089, 0.036, 0.12, 0.167],
        [0, 0.03, 0.04, 0.123, 0.183],
      ],
      8,
    );
    const sole = tube(WHITE, 0.124, 0.124, 0.03, 0.015, x);
    sole.scale.z = 1.5;
    sole.position.z = 0.04;
    suit.add(
      sleeve(side, top, short),
      outlined(part(shoe, shoes, [x, 0, 0]), 1.035),
      sole,
    );
  }
  return suit;
}

function jeans(suit: THREE.Group, color: number, cuff: number, waist: number) {
  for (const x of [-0.145, 0.145]) {
    suit.add(
      outlined(tube(color, 0.139, 0.11, 0.51, 0.395, x), 1.04),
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
  const zip = patch(0x55a795, [0.018, 0.475, 0.016], [0, 0.884, 0.206]);
  zip.rotation.x = -0.09;
  suit.add(zip);
  for (const x of [-0.145, 0.145]) {
    suit.add(
      outlined(tube(0x9d80c9, 0.096, 0.078, 0.32, 0.29, x), 1.04),
      outlined(tube(0x7759a3, 0.14, 0.144, 0.27, 0.53, x)),
      patch(WHITE, [0.022, 0.266, 0.029], [x * 1.7, 0.53, 0.1]),
    );
  }
  return suit;
}

function dress() {
  const peach = 0xffbca9;
  const suit = base(peach, 0x925e4d, true);
  const skirt = tube(peach, 0.274, 0.41, 0.46, 0.61);
  skirt.scale.z = 0.8;
  suit.add(outlined(skirt));
  for (const x of [-0.145, 0.145]) {
    suit.add(tube(WHITE, 0.098, 0.07, 0.35, 0.3, x));
  }
  return suit;
}

function overalls() {
  const suit = base(0xffda79, 0xfa98b3);
  jeans(suit, DENIM, 0x92acd3, DENIM);
  suit.add(patch(DENIM, [0.36, 0.29, 0.448], [0, 0.805, 0]));
  suit.add(patch(0x7195c5, [0.17, 0.12, 0.02], [0, 0.82, 0.23]));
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
