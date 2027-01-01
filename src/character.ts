import * as THREE from "three";

// Pastel colors for the first character. Later issues make them selectable.
const COLOR = {
  skin: 0xffdcc8,
  hair: 0xf7a8c8,
  hairTie: 0xb89be0,
  outfit: 0xfff0a0,
  outfitTrim: 0xffe27a,
  shoe: 0xffe27a,
  sole: 0xffffff,
  eye: 0x6a4c93,
  eyeLight: 0xffffff,
  blush: 0xffb0b8,
  mouth: 0xc9667a,
} as const;

type Vec3 = readonly [number, number, number];

let gradientMap: THREE.DataTexture | undefined;

// Three bands of light give the toon look.
function toonGradient(): THREE.DataTexture {
  if (!gradientMap) {
    gradientMap = new THREE.DataTexture(
      new Uint8Array([150, 205, 255]),
      3,
      1,
      THREE.RedFormat,
    );
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

function part(
  geometry: THREE.BufferGeometry,
  color: number,
  position: Vec3,
  scale: Vec3 = [1, 1, 1],
): THREE.Mesh {
  const material = new THREE.MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  return mesh;
}

// Low segment counts keep every shape low-poly.
function ball(radius: number): THREE.SphereGeometry {
  return new THREE.SphereGeometry(radius, 12, 9);
}

function buildHead(): THREE.Group {
  const head = new THREE.Group();
  const skull = part(ball(0.5), COLOR.skin, [0, 1.58, 0], [1, 0.92, 0.95]);
  skull.name = "head";
  head.add(skull);
  head.add(
    part(
      new THREE.CylinderGeometry(0.09, 0.1, 0.16, 8),
      COLOR.skin,
      [0, 1.16, 0],
    ),
  );
  return head;
}

function buildFace(): THREE.Group {
  const face = new THREE.Group();
  for (const side of [-1, 1]) {
    const eye = part(
      ball(0.085),
      COLOR.eye,
      [side * 0.18, 1.52, 0.43],
      [1, 1.35, 0.4],
    );
    eye.name = "eye";
    face.add(eye);
    face.add(
      part(ball(0.03), COLOR.eyeLight, [side * 0.18 + 0.03, 1.57, 0.455]),
    );
    const blush = part(
      ball(0.07),
      COLOR.blush,
      [side * 0.3, 1.42, 0.36],
      [1, 0.6, 0.3],
    );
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

function buildHair(): THREE.Group {
  const hair = new THREE.Group();
  const cap = new THREE.SphereGeometry(
    0.54,
    12,
    9,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  hair.add(part(cap, COLOR.hair, [0, 1.63, 0], [1, 0.95, 1]));
  hair.add(part(ball(0.5), COLOR.hair, [0, 1.5, -0.13], [1, 1.1, 0.8]));
  for (const side of [-1, 1]) {
    const lock = part(new THREE.ConeGeometry(0.09, 0.5, 5), COLOR.hair, [
      side * 0.46,
      1.42,
      0.06,
    ]);
    lock.rotation.x = Math.PI;
    hair.add(lock);
  }
  hair.add(buildPonytail());
  return hair;
}

function buildPonytail(): THREE.Group {
  const ponytail = new THREE.Group();
  ponytail.name = "ponytail";
  ponytail.position.set(0, 2.05, -0.5);
  ponytail.rotation.x = 0.25;
  ponytail.add(part(ball(0.09), COLOR.hairTie, [0, 0, 0]));
  const tail = part(
    new THREE.ConeGeometry(0.22, 1.1, 6),
    COLOR.hair,
    [0, -0.55, 0],
  );
  tail.rotation.x = Math.PI;
  ponytail.add(tail);
  return ponytail;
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
    arm.add(part(ball(0.07), COLOR.skin, [0, -0.45, 0]));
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

// Builds one chibi character from original low-poly shapes.
// The front faces +z. It stands on y = 0.
export function createCharacter(): THREE.Group {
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
  return character;
}
