import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOOK,
  EXTRA_OUTFITS,
  EYES,
  HAIR_COLORS,
  HAIR_STYLES,
  NAMES,
  OUTFITS,
  SHOP_OUTFITS,
  SKIN_TONES,
  isValidChoice,
  optionsOf,
  pick,
  withChoice,
  type Category,
} from "./choices";

const CATEGORIES: Category[] = [
  "name",
  "skin",
  "eyes",
  "hairStyle",
  "hairColor",
  "outfit",
];

describe("shop outfits", () => {
  it("has four start outfits and four different extra outfits", () => {
    expect(OUTFITS).toHaveLength(4);
    expect(EXTRA_OUTFITS).toHaveLength(4);
    expect(SHOP_OUTFITS.map(({ id }) => id)).toHaveLength(
      new Set(SHOP_OUTFITS.map(({ id }) => id)).size,
    );
    expect(optionsOf("outfit")).toBe(SHOP_OUTFITS);
    for (const outfit of SHOP_OUTFITS) {
      expect(outfit.icon).not.toBe("");
      expect(outfit.label).not.toBe("");
    }
  });

  it("accepts each extra outfit in a look", () => {
    for (const { id } of EXTRA_OUTFITS) {
      expect(isValidChoice("outfit", id)).toBe(true);
    }
  });
});

describe("option lists", () => {
  it("has a short list of names, four skin tones and three eye options", () => {
    expect(NAMES.length).toBeGreaterThanOrEqual(4);
    expect(NAMES.length).toBeLessThanOrEqual(8);
    expect(SKIN_TONES).toHaveLength(4);
    expect(EYES).toHaveLength(3);
  });

  it.each(CATEGORIES)("gives %s options unique IDs and labels", (category) => {
    const list = optionsOf(category);
    expect(new Set(list.map((o) => o.id)).size).toBe(list.length);
    expect(new Set(list.map((o) => o.label)).size).toBe(list.length);
    for (const option of list) {
      expect(option.id).toMatch(/^[a-z]+$/);
      expect(option.label).not.toBe("");
    }
  });

  it("gives each skin tone a different color and each eye an icon", () => {
    expect(new Set(SKIN_TONES.map((s) => s.color)).size).toBe(4);
    for (const eyes of EYES) {
      expect(eyes.icon).not.toBe("");
    }
  });

  it("starts with the first option of each category", () => {
    expect(DEFAULT_LOOK).toEqual({
      name: NAMES[0].id,
      skin: SKIN_TONES[0].id,
      eyes: EYES[0].id,
      hairStyle: HAIR_STYLES[0].id,
      hairColor: HAIR_COLORS[0].id,
      outfit: OUTFITS[0].id,
    });
  });
});

describe("withChoice", () => {
  it.each(
    CATEGORIES.flatMap((category) =>
      optionsOf(category).map((option) => [category, option.id] as const),
    ),
  )("accepts %s option %s and keeps the other values", (category, id) => {
    const start = {
      ...DEFAULT_LOOK,
      name: "cloud",
      skin: "deep",
      eyes: "happy",
    };
    const next = withChoice(start, category, id);
    expect(next[category]).toBe(id);
    for (const other of CATEGORIES.filter((c) => c !== category)) {
      expect(next[other]).toBe(start[other]);
    }
    expect(start).toEqual({
      ...DEFAULT_LOOK,
      name: "cloud",
      skin: "deep",
      eyes: "happy",
    });
  });

  it.each(["", "unknown", "STAR", "__proto__", "constructor", " star"])(
    "rejects the ID %j",
    (id) => {
      for (const category of CATEGORIES) {
        expect(isValidChoice(category, id)).toBe(false);
        expect(withChoice(DEFAULT_LOOK, category, id)).toBe(DEFAULT_LOOK);
      }
    },
  );

  it("rejects an ID from another category", () => {
    expect(isValidChoice("eyes", "deep")).toBe(false);
    expect(isValidChoice("skin", "star")).toBe(false);
  });

  it.each(["hair", "", "__proto__", "toString", "constructor"])(
    "rejects the category %j",
    (category) => {
      expect(isValidChoice(category, "star")).toBe(false);
      expect(withChoice(DEFAULT_LOOK, category as Category, "star")).toBe(
        DEFAULT_LOOK,
      );
    },
  );

  it.each([undefined, null, 1, {}, ["star"]])(
    "rejects the value %j that is not a string",
    (value) => {
      expect(isValidChoice("name", value)).toBe(false);
      expect(isValidChoice(value, "star")).toBe(false);
    },
  );
});

describe("hair options", () => {
  it("has six styles and exactly eight colors", () => {
    expect(HAIR_STYLES.map((style) => style.id)).toEqual([
      "ponytail",
      "bob",
      "waves",
      "buns",
      "braids",
      "curls",
    ]);
    expect(HAIR_COLORS).toHaveLength(8);
    expect(new Set(HAIR_COLORS.map((c) => c.color)).size).toBe(8);
  });

  it("keeps style and color independent", () => {
    const start = withChoice(DEFAULT_LOOK, "hairStyle", "braids");
    const next = withChoice(start, "hairColor", "mint");
    expect(next).toEqual({
      ...DEFAULT_LOOK,
      hairStyle: "braids",
      hairColor: "mint",
    });
    expect(withChoice(next, "hairStyle", "bob").hairColor).toBe("mint");
    expect(withChoice(next, "hairColor", "red").hairStyle).toBe("braids");
  });

  it("does not put coins or prices into a look", () => {
    expect(Object.keys(DEFAULT_LOOK).sort()).toEqual([
      "eyes",
      "hairColor",
      "hairStyle",
      "name",
      "outfit",
      "skin",
    ]);
  });
});

describe("pick", () => {
  it("finds an option and falls back to the first one", () => {
    expect(pick(SKIN_TONES, "brown").id).toBe("brown");
    expect(pick(SKIN_TONES, "nope")).toBe(SKIN_TONES[0]);
  });
});
