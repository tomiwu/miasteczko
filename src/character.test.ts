import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { applyLook, createCharacter } from "./character";
import { DEFAULT_LOOK, EYES, SKIN_TONES, pick } from "./choices";

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      found.push(node);
    }
  });
  return found;
}

function named(root: THREE.Object3D, name: string): THREE.Object3D {
  const node = root.getObjectByName(name);
  if (!node) {
    throw new Error(`Missing part: ${name}`);
  }
  return node;
}

describe("createCharacter", () => {
  const character = createCharacter();
  character.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(character);

  it("uses only solid toon-shaded shapes", () => {
    const all = meshes(character);
    expect(all.length).toBeGreaterThan(20);
    for (const mesh of all) {
      expect(mesh.material).toBeInstanceOf(THREE.MeshToonMaterial);
      expect(mesh.geometry).not.toBeInstanceOf(THREE.PlaneGeometry);
      expect((mesh.material as THREE.MeshToonMaterial).map).toBeNull();
    }
  });

  it("keeps the shapes low-poly", () => {
    const triangles = meshes(character).reduce(
      (sum, mesh) => sum + (mesh.geometry.index?.count ?? 0) / 3,
      0,
    );
    expect(triangles).toBeLessThan(3000);
  });

  it("has a large chibi head on a small body", () => {
    const headBox = new THREE.Box3().setFromObject(named(character, "head"));
    const headHeight = headBox.max.y - headBox.min.y;
    expect(headHeight / (box.max.y - box.min.y)).toBeGreaterThan(0.38);
    expect(box.min.y).toBeCloseTo(0, 1);
  });

  it("looks different from the front and the back", () => {
    const eye = new THREE.Box3().setFromObject(named(character, "eye"));
    const tail = new THREE.Box3().setFromObject(named(character, "ponytail"));
    expect(eye.min.z).toBeGreaterThan(0);
    expect(tail.max.z).toBeLessThan(0);
  });

  it("shares one gradient map between all materials", () => {
    const maps = new Set(
      meshes(character).map(
        (m) => (m.material as THREE.MeshToonMaterial).gradientMap,
      ),
    );
    expect(maps.size).toBe(1);
  });
});

function skinColors(root: THREE.Object3D): number[] {
  return meshes(root)
    .filter((mesh) => mesh.userData["skin"])
    .map((mesh) => (mesh.material as THREE.MeshToonMaterial).color.getHex());
}

function eyeStyle(root: THREE.Object3D): unknown {
  return named(root, "eyes").userData["style"];
}

describe("applyLook", () => {
  it.each(SKIN_TONES.map((tone) => [tone.id, tone.color] as const))(
    "paints each skin part with the skin tone %s",
    (id, color) => {
      const character = createCharacter({ ...DEFAULT_LOOK, skin: id });
      const colors = skinColors(character);
      expect(colors.length).toBeGreaterThanOrEqual(4);
      expect(new Set(colors)).toEqual(new Set([color]));
    },
  );

  it.each(EYES.map((eyes) => eyes.id))("builds the eye style %s", (id) => {
    const character = createCharacter({ ...DEFAULT_LOOK, eyes: id });
    expect(eyeStyle(character)).toBe(id);
    const eyes = named(character, "eyes") as THREE.Group;
    expect(eyes.children.filter((c) => c.name === "eye")).toHaveLength(2);
    const box = new THREE.Box3().setFromObject(eyes);
    expect(box.min.z).toBeGreaterThan(0);
  });

  it("builds each eye style with different shapes", () => {
    const counts = EYES.map(
      (eyes) =>
        named(createCharacter({ ...DEFAULT_LOOK, eyes: eyes.id }), "eyes")
          .children.length,
    );
    expect(new Set(counts).size).toBe(3);
  });

  it("changes only the eyes when the eyes change", () => {
    const character = createCharacter({ ...DEFAULT_LOOK, skin: "deep" });
    const others = meshes(character).filter(
      (mesh) => !named(character, "eyes").children.includes(mesh),
    );
    applyLook(character, { ...DEFAULT_LOOK, skin: "deep", eyes: "happy" });
    expect(eyeStyle(character)).toBe("happy");
    expect(new Set(skinColors(character))).toEqual(
      new Set([pick(SKIN_TONES, "deep").color]),
    );
    expect(meshes(character).filter((m) => others.includes(m))).toHaveLength(
      others.length,
    );
  });

  it("changes only the skin when the skin changes", () => {
    const character = createCharacter({ ...DEFAULT_LOOK, eyes: "sparkle" });
    const eyes = named(character, "eyes");
    const pieces = [...eyes.children];
    applyLook(character, { ...DEFAULT_LOOK, eyes: "sparkle", skin: "warm" });
    expect(named(character, "eyes")).toBe(eyes);
    expect(eyes.children).toEqual(pieces);
    expect(new Set(skinColors(character))).toEqual(
      new Set([pick(SKIN_TONES, "warm").color]),
    );
  });

  it("keeps the hair and outfit colors when the skin changes", () => {
    const character = createCharacter();
    const before = meshes(character)
      .filter((m) => !m.userData["skin"] && m.parent?.name !== "eyes")
      .map((m) => (m.material as THREE.MeshToonMaterial).color.getHex());
    applyLook(character, { ...DEFAULT_LOOK, skin: "brown", eyes: "happy" });
    const after = meshes(character)
      .filter((m) => !m.userData["skin"] && m.parent?.name !== "eyes")
      .map((m) => (m.material as THREE.MeshToonMaterial).color.getHex());
    expect(after).toEqual(before);
  });

  it("uses the first option for an unknown ID", () => {
    const character = createCharacter({ ...DEFAULT_LOOK, skin: "deep" });
    applyLook(character, { name: "x", skin: "nope", eyes: "nope" });
    expect(new Set(skinColors(character))).toEqual(
      new Set([SKIN_TONES[0].color]),
    );
    expect(eyeStyle(character)).toBe(EYES[0].id);
  });

  it("frees the old eye shapes when the eyes change", () => {
    const character = createCharacter();
    const old = named(character, "eyes").children[0] as THREE.Mesh;
    let freed = false;
    old.geometry.addEventListener("dispose", () => {
      freed = true;
    });
    applyLook(character, { ...DEFAULT_LOOK, eyes: "happy" });
    expect(freed).toBe(true);
  });

  it("keeps the same eye style without a rebuild", () => {
    const character = createCharacter();
    const first = named(character, "eyes").children[0];
    applyLook(character, DEFAULT_LOOK);
    expect(named(character, "eyes").children[0]).toBe(first);
  });
});
