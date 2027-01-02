import * as THREE from "three";
import { SHOP_OUTFITS, pick } from "./choices";
import { disposeTree, outlined, part, profile, type Vec3 } from "./parts";

const WHITE = 0xfffaf3;
const DENIM = 0x5278ac;
const GOLD = 0xffce68;
// A leg turns about this height when the character walks.
export const HIP_HEIGHT = 0.6;
export const SOLE_CENTER = 0.04;
const SOLE_RADIUS = 0.124;
export const SOLE_REACH = SOLE_RADIUS * 1.5;
// The angle of an arm that hangs at the side.
export const ARM_REST = 0.42;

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
  arm.rotation.z = side * ARM_REST;
  // The renderer finds the arm by this mark. A townsperson lifts it to wave.
  arm.userData["side"] = side;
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

// The renderer finds a leg by this mark. Walking swings it.
function hip(side: number) {
  const leg = new THREE.Group();
  leg.position.y = HIP_HEIGHT;
  leg.userData["leg"] = side;
  return leg;
}

// Puts parts on the leg at this side. Their height is above the ground.
function addToLeg(suit: THREE.Group, x: number, ...parts: THREE.Object3D[]) {
  const leg = suit.children.find((c) => c.userData["leg"] === Math.sign(x))!;
  for (const item of parts) item.position.y -= HIP_HEIGHT;
  leg.add(...parts);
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
    const sole = tube(WHITE, SOLE_RADIUS, SOLE_RADIUS, 0.03, 0.015, x);
    sole.scale.z = SOLE_REACH / SOLE_RADIUS;
    sole.position.z = SOLE_CENTER;
    suit.add(sleeve(side, top, short), hip(side));
    addToLeg(suit, x, outlined(part(shoe, shoes, [x, 0, 0]), 1.035), sole);
  }
  return suit;
}

function jeans(suit: THREE.Group, color: number, cuff: number, waist: number) {
  for (const x of [-0.145, 0.145]) {
    addToLeg(
      suit,
      x,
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
    addToLeg(
      suit,
      x,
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
    addToLeg(suit, x, tube(WHITE, 0.098, 0.07, 0.35, 0.3, x));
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

// A band around the torso. The torso is wider at the bottom.
function band(suit: THREE.Group, color: number, y: number, height = 0.05) {
  const width = 0.306 - (y - 0.714) * 0.193 + 0.012;
  const ring = tube(color, width, width, height, y);
  ring.scale.z = 0.78;
  suit.add(ring);
}

// Bare legs. The skin tone colors them.
function legs(suit: THREE.Group, top: number) {
  for (const x of [-0.145, 0.145]) {
    const leg = tube(WHITE, 0.098, 0.07, top - 0.13, (top + 0.13) / 2, x);
    leg.userData["skin"] = true;
    addToLeg(suit, x, leg);
  }
}

// The hood lies around the neck.
function hood(suit: THREE.Group, color: number) {
  const ring = part(
    new THREE.TorusGeometry(0.17, 0.06, 4, 8),
    color,
    [0, 1.14, -0.04],
  );
  ring.rotation.x = Math.PI / 2;
  suit.add(outlined(ring));
}

// Pattern: pink stripes on the shirt. Shape: short blue trousers.
function stripes() {
  const suit = base(0xfff4e0, 0x6f8fd6, true);
  for (const y of [0.78, 0.9, 1.02]) {
    band(suit, 0xf58fa8, y);
  }
  legs(suit, 0.5);
  for (const x of [-0.145, 0.145]) {
    addToLeg(
      suit,
      x,
      outlined(tube(0x6f8fd6, 0.139, 0.125, 0.26, 0.52, x), 1.04),
    );
  }
  return suit;
}

// Shape: a hood and a pocket on a wide sweatshirt.
function hoodie() {
  const suit = base(0x8fd0f0);
  hood(suit, 0x6fb7dc);
  suit.add(patch(0x6fb7dc, [0.26, 0.1, 0.03], [0, 0.78, 0.216]));
  jeans(suit, 0x6d7fb8, 0x556699, 0x6fb7dc);
  return suit;
}

// Pattern: a short skirt with two colors of check bands.
function plaid() {
  const suit = base(0xfff0f4, 0x7c5a9e, true);
  const skirt = tube(0xe87a90, 0.25, 0.37, 0.3, 0.55);
  skirt.scale.z = 0.8;
  suit.add(outlined(skirt));
  for (const [y, color] of [
    [0.6, 0xb8506a],
    [0.5, 0xffffff],
    [0.42, 0xb8506a],
  ] as const) {
    const width = 0.25 + (0.7 - y) * 0.4 + 0.01;
    const ring = tube(color, width, width, 0.035, y);
    ring.scale.z = 0.8;
    suit.add(ring);
  }
  legs(suit, 0.4);
  return suit;
}

// Shape: a long yellow coat with buttons and a hood.
function raincoat() {
  const suit = base(0xffd84d, 0x3b6ea8);
  const coat = tube(0xffd84d, 0.3, 0.4, 0.5, 0.45);
  coat.scale.z = 0.8;
  suit.add(outlined(coat));
  hood(suit, 0xf2c230);
  for (const y of [0.6, 0.45, 0.3]) {
    const z = (0.3 + (0.7 - y) * 0.2) * 0.8 + 0.01;
    suit.add(part(new THREE.SphereGeometry(0.03, 6, 4), 0x3b6ea8, [0, y, z]));
  }
  legs(suit, 0.2);
  return suit;
}

const styles = {
  sweater,
  sports,
  dress,
  overalls,
  stripes,
  hoodie,
  plaid,
  raincoat,
};

export function setOutfit(character: THREE.Group, id: string): void {
  const style = pick(SHOP_OUTFITS, id).id;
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
