import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { applyLook, createCharacter } from "./character";
import { setHair } from "./hair";
import {
  DEFAULT_LOOK,
  EYES,
  HAIR_COLORS,
  HAIR_STYLES,
  EXTRA_OUTFITS,
  SHOP_OUTFITS,
  SKIN_TONES,
  pick,
} from "./choices";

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

  it.each(SHOP_OUTFITS)("keeps the $id outfit low-poly", ({ id }) => {
    const triangles = meshes(
      createCharacter({ ...DEFAULT_LOOK, outfit: id }),
    ).reduce((sum, mesh) => sum + (mesh.geometry.index?.count ?? 0) / 3, 0);
    expect(triangles).toBeLessThan(3000);
  });

  it.each(HAIR_STYLES)("keeps $id and its outlines low-poly", ({ id }) => {
    const look = { ...DEFAULT_LOOK, hairStyle: id, eyes: "sparkle" };
    const model = createCharacter(look);
    for (const outfit of SHOP_OUTFITS) {
      applyLook(model, { ...look, outfit: outfit.id });
      const triangles = meshes(model).reduce((sum, { geometry }) => {
        const vertices = geometry.index ?? geometry.getAttribute("position");
        return sum + vertices.count / 3;
      }, 0);
      // Braids and curls need more triangles for the outline of each lock.
      expect(triangles).toBeLessThan(3600);
    }
    for (const name of ["head", "hair", "outfit"]) {
      const shells = meshes(named(model, name)).filter(
        (mesh) => (mesh.material as THREE.Material).side === THREE.BackSide,
      );
      expect(shells.length).toBeGreaterThan(0);
      for (const shell of shells) {
        expect(shell.scale.x).toBeGreaterThan(1);
        expect(shell.scale.y).toBeGreaterThan(1);
        expect(shell.scale.z).toBeGreaterThan(1);
      }
    }
  });

  it.each(["round", "sparkle"])(
    "shows large %s eyes with highlights",
    (eyes) => {
      const model = createCharacter({ ...DEFAULT_LOOK, eyes });
      const size = new THREE.Box3()
        .setFromObject(named(model, "eye"))
        .getSize(new THREE.Vector3());
      expect(size.x).toBeGreaterThan(0.19);
      expect(size.y).toBeGreaterThan(0.19);
      for (const name of ["iris", "pupil", "lash", "brow"]) {
        expect(model.getObjectsByProperty("name", name)).toHaveLength(2);
      }
      const lights = model.getObjectsByProperty("name", "highlight");
      expect(lights).toHaveLength(eyes === "round" ? 2 : 4);
      model.updateMatrixWorld();
      for (const light of lights) {
        const center = new THREE.Box3()
          .setFromObject(light)
          .getCenter(new THREE.Vector3());
        const ray = new THREE.Raycaster(
          new THREE.Vector3(center.x, center.y, 3),
          new THREE.Vector3(0, 0, -1),
        );
        expect(ray.intersectObject(model)[0]?.object).toBe(light);
      }
    },
  );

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
    applyLook(character, {
      name: "x",
      skin: "nope",
      eyes: "nope",
      hairStyle: "nope",
      hairColor: "nope",
      outfit: "nope",
    });
    expect(new Set(skinColors(character))).toEqual(
      new Set([SKIN_TONES[0].color]),
    );
    expect(eyeStyle(character)).toBe(EYES[0].id);
    expect(named(character, "outfit").userData["style"]).toBe("sweater");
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

describe("shop outfits", () => {
  // The shapes and the colors of an outfit, without the outline shells.
  const signature = (id: string): string => {
    const model = createCharacter({ ...DEFAULT_LOOK, outfit: id });
    const parts = meshes(named(model, "outfit")).filter(
      (mesh) => mesh.name !== "outline",
    );
    const colors = new Set(
      parts.map((mesh) =>
        (mesh.material as THREE.MeshToonMaterial).color.getHex(),
      ),
    );
    return `${parts.length}:${[...colors].sort().join(",")}`;
  };

  it("gives all eight outfits a different shape or pattern", () => {
    const all = SHOP_OUTFITS.map(({ id }) => signature(id));
    expect(new Set(all).size).toBe(8);
  });

  it.each(EXTRA_OUTFITS)("keeps the $id outfit near the body", ({ id }) => {
    const model = createCharacter({ ...DEFAULT_LOOK, outfit: id });
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(named(model, "outfit"));
    expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(box.max.y).toBeLessThan(1.3);
    expect(box.max.x).toBeLessThan(0.6);
    expect(box.min.x).toBeGreaterThan(-0.6);
    expect(box.max.z).toBeLessThan(0.5);
  });
});

describe("outfits", () => {
  it.each([
    ["sweater", 0.676],
    ["overalls", 0.64],
  ] as const)(
    "keeps the waist of the %s clear of the layer below it",
    (outfit, waist) => {
      const model = createCharacter({ ...DEFAULT_LOOK, outfit });
      model.updateMatrixWorld();
      const colorAt = (y: number, x = 0.05) => {
        const ray = new THREE.Raycaster(
          new THREE.Vector3(x, y, 1),
          new THREE.Vector3(0, 0, -1),
        );
        const hit = ray.intersectObject<THREE.Mesh>(model)[0]!;
        return (hit.object.material as THREE.MeshToonMaterial).color.getHex();
      };
      expect(colorAt(waist)).toBe(colorAt(0.73));
      expect(colorAt(0.62, 0.245)).toBe(colorAt(0.62));
    },
  );

  it("replaces the clothes, frees the old shapes and keeps the skin tone", () => {
    const character = createCharacter();
    const head = named(character, "head");
    for (const { id: outfit } of SHOP_OUTFITS.slice(1)) {
      const old = meshes(named(character, "outfit"));
      let freed = 0;
      for (const mesh of old) {
        mesh.geometry.addEventListener("dispose", () => freed++);
      }
      applyLook(character, { ...DEFAULT_LOOK, outfit, skin: "deep" });
      expect(freed).toBe(old.length);
      expect(named(character, "head")).toBe(head);
      expect(new Set(skinColors(character))).toEqual(
        new Set([pick(SKIN_TONES, "deep").color]),
      );
      expect(named(character, "outfit").userData["style"]).toBe(outfit);
      expect(character.getObjectsByProperty("name", "outfit")).toHaveLength(1);
    }
  });
});

function hairMeshes(root: THREE.Object3D): THREE.Mesh[] {
  return meshes(named(root, "hair")).filter((m) => m.userData["hair"]);
}

function hairColors(root: THREE.Object3D): Set<number> {
  return new Set(
    hairMeshes(root).map((m) =>
      (m.material as THREE.MeshToonMaterial).color.getHex(),
    ),
  );
}

const ALL_HAIR = HAIR_STYLES.flatMap((style) =>
  HAIR_COLORS.map((color) => [style.id, color.id, color.color] as const),
);

describe("hair", () => {
  it("covers all 48 combinations of style and color", () => {
    expect(ALL_HAIR).toHaveLength(48);
  });

  it.each(ALL_HAIR)(
    "builds the style %s in the color %s",
    (style, color, hex) => {
      const character = createCharacter({
        ...DEFAULT_LOOK,
        hairStyle: style,
        hairColor: color,
      });
      const hair = named(character, "hair");
      expect(hair.userData["style"]).toBe(style);
      expect(hairMeshes(character).length).toBeGreaterThanOrEqual(3);
      expect(hairColors(character)).toEqual(new Set([hex]));
      // Hair must stay on the head and behind the face.
      const box = new THREE.Box3().setFromObject(hair);
      expect(box.max.y).toBeGreaterThan(1.9);
      expect(box.min.y).toBeGreaterThan(0.5);
    },
  );

  it("gives each style a different shape", () => {
    const sizes = HAIR_STYLES.map((style) => {
      const character = createCharacter({
        ...DEFAULT_LOOK,
        hairStyle: style.id,
      });
      const box = new THREE.Box3().setFromObject(named(character, "hair"));
      return [
        hairMeshes(character).length,
        box.min.y.toFixed(2),
        box.max.y.toFixed(2),
        box.max.x.toFixed(2),
      ].join("/");
    });
    expect(new Set(sizes).size).toBe(6);
  });

  it.each(HAIR_STYLES.map((style) => style.id))(
    "keeps the style %s off the eyes",
    (id) => {
      const character = createCharacter({ ...DEFAULT_LOOK, hairStyle: id });
      const center = new THREE.Box3()
        .setFromObject(named(character, "eye"))
        .getCenter(new THREE.Vector3());
      for (const mesh of hairMeshes(character)) {
        const box = new THREE.Box3().setFromObject(mesh);
        expect(box.containsPoint(center)).toBe(false);
      }
    },
  );

  // The cap outline alone is not enough. Outer hair hides it.
  it.each(HAIR_STYLES)(
    "outlines each $id part that goes past the cap",
    ({ id }) => {
      const model = createCharacter({ ...DEFAULT_LOOK, hairStyle: id });
      const [cap, ...others] = hairMeshes(model).map((mesh) => ({
        mesh,
        box: new THREE.Box3().setFromBufferAttribute(
          mesh.geometry.getAttribute("position") as THREE.BufferAttribute,
        ),
      }));
      const outer = others.filter(
        ({ box }) =>
          box.max.x > cap!.box.max.x + 0.001 ||
          box.min.z < cap!.box.min.z - 0.001,
      );
      expect(outer.length).toBeGreaterThan(0);
      for (const { mesh } of [cap!, ...outer]) {
        expect(mesh.getObjectByName("outline")).toBeDefined();
      }
    },
  );

  it("does not stack hair models after many changes", () => {
    const character = createCharacter();
    const count = (): number => meshes(named(character, "hair")).length;
    const counts = new Map<string, number>();
    for (let round = 0; round < 3; round += 1) {
      for (const style of HAIR_STYLES) {
        applyLook(character, { ...DEFAULT_LOOK, hairStyle: style.id });
        counts.set(style.id, counts.get(style.id) ?? count());
        expect(count()).toBe(counts.get(style.id));
      }
    }
    expect(character.children.filter((c) => c.name === "hair")).toHaveLength(1);
    expect(meshes(character)).toHaveLength(new Set(meshes(character)).size);
  });

  it("changes the color without a rebuild and keeps the style", () => {
    const character = createCharacter({ ...DEFAULT_LOOK, hairStyle: "buns" });
    const shapes = [...named(character, "hair").children];
    applyLook(character, {
      ...DEFAULT_LOOK,
      hairStyle: "buns",
      hairColor: "blue",
    });
    expect(named(character, "hair").children).toEqual(shapes);
    expect(hairColors(character)).toEqual(
      new Set([pick(HAIR_COLORS, "blue").color]),
    );
  });

  it("changes the style and keeps the color", () => {
    const character = createCharacter({ ...DEFAULT_LOOK, hairColor: "red" });
    applyLook(character, {
      ...DEFAULT_LOOK,
      hairColor: "red",
      hairStyle: "curls",
    });
    expect(hairColors(character)).toEqual(
      new Set([pick(HAIR_COLORS, "red").color]),
    );
  });

  it("does not change the face, the skin or the eyes", () => {
    const character = createCharacter({
      ...DEFAULT_LOOK,
      skin: "deep",
      eyes: "happy",
    });
    const eyes = [...named(character, "eyes").children];
    const face = meshes(character).filter(
      (m) => m.userData["skin"] || m.parent?.name === "eyes",
    );
    const before = face.map((m) =>
      (m.material as THREE.MeshToonMaterial).color.getHex(),
    );
    applyLook(character, {
      ...DEFAULT_LOOK,
      skin: "deep",
      eyes: "happy",
      hairStyle: "waves",
      hairColor: "black",
    });
    expect(named(character, "eyes").children).toEqual(eyes);
    expect(
      face.map((m) => (m.material as THREE.MeshToonMaterial).color.getHex()),
    ).toEqual(before);
  });

  it("frees the old hair shapes when the style changes", () => {
    const character = createCharacter();
    const old = hairMeshes(character)[0] as THREE.Mesh;
    let freed = false;
    old.geometry.addEventListener("dispose", () => {
      freed = true;
    });
    applyLook(character, { ...DEFAULT_LOOK, hairStyle: "bob" });
    expect(freed).toBe(true);
  });

  it("frees each shared hair shape and material only once", () => {
    const model = createCharacter();
    const hair = meshes(named(model, "hair"));
    const shapes = new Set(hair.map((mesh) => mesh.geometry));
    const materials = new Set(
      hair.map((mesh) => mesh.material as THREE.Material),
    );
    let freedShapes = 0;
    let freedMaterials = 0;
    for (const shape of shapes)
      shape.addEventListener("dispose", () => freedShapes++);
    for (const material of materials)
      material.addEventListener("dispose", () => freedMaterials++);
    applyLook(model, { ...DEFAULT_LOOK, hairStyle: "curls" });
    expect(freedShapes).toBe(shapes.size);
    expect(freedMaterials).toBe(materials.size);
  });

  it("uses the first option for an unknown ID and the ponytail for an unknown style", () => {
    const character = createCharacter({ ...DEFAULT_LOOK, hairStyle: "bob" });
    applyLook(character, {
      ...DEFAULT_LOOK,
      hairStyle: "nope",
      hairColor: "nope",
    });
    expect(named(character, "hair").userData["style"]).toBe("ponytail");
    expect(hairColors(character)).toEqual(new Set([HAIR_COLORS[0].color]));
    setHair(character, "unknown", 0x123456);
    expect(named(character, "ponytail")).toBeDefined();
    expect(hairColors(character)).toEqual(new Set([0x123456]));
  });
});
