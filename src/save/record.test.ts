import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK } from "../choices";
import type { Character } from "../draft";
import {
  SAVE_LIMIT_BYTES,
  SAVE_VERSION,
  fitsLimit,
  parseSave,
  serializeSave,
} from "./record";

const OUTFITS = ["sweater", "sports", "dress", "overalls"];
const character: Character = {
  look: { ...DEFAULT_LOOK, name: "cloud", hairStyle: "bob" },
  outfits: OUTFITS,
  hairStyles: ["bob"],
  coins: 30,
};
const record = () =>
  JSON.parse(serializeSave(character)) as Record<string, unknown>;
const parse = (value: unknown) => parseSave(JSON.stringify(value));

describe("serializeSave and parseSave", () => {
  it("writes a versioned record and reads it back", () => {
    expect(record()["version"]).toBe(SAVE_VERSION);
    expect(parseSave(serializeSave(character))).toEqual(character);
  });

  it("keeps the record far below the limit", () => {
    expect(serializeSave(character).length).toBeLessThan(400);
  });

  it("drops duplicate and extra values", () => {
    const read = parse({
      ...record(),
      extra: "x",
      outfits: [...OUTFITS, "sweater"],
    });
    expect(read).toEqual(character);
  });

  it("keeps an extra outfit that the player owns and wears", () => {
    const owner: Character = {
      ...character,
      look: { ...character.look, outfit: "raincoat" },
      outfits: [...OUTFITS, "raincoat"],
    };
    expect(parseSave(serializeSave(owner))).toEqual(owner);
  });

  it("accepts the largest balance and zero", () => {
    expect(parse({ ...record(), coins: 0 })?.coins).toBe(0);
    expect(parse({ ...record(), coins: 1_000_000 })?.coins).toBe(1_000_000);
  });
});

describe("invalid records", () => {
  it.each([
    ["not JSON", "{oops"],
    ["empty text", ""],
    ["null", "null"],
    ["an array", "[]"],
    ["a number", "7"],
  ])("rejects %s", (_name, text) => {
    expect(parseSave(text)).toBeUndefined();
  });

  it.each([
    ["no version", { version: undefined }],
    ["a text version", { version: "1" }],
    ["a fraction version", { version: 0.5 }],
    ["a negative version", { version: -1 }],
    ["a newer version", { version: SAVE_VERSION + 1 }],
    ["a missing look", { look: undefined }],
    ["a look that is not an object", { look: "star" }],
    ["an unknown look ID", { look: { ...DEFAULT_LOOK, skin: "green" } }],
    ["a look with a wrong type", { look: { ...DEFAULT_LOOK, eyes: 3 } }],
    ["outfits that are not a list", { outfits: "sweater" }],
    ["an unknown outfit", { outfits: [...OUTFITS, "cape"] }],
    [
      "outfits without the chosen one",
      { look: { ...DEFAULT_LOOK, outfit: "dress" }, outfits: ["sweater"] },
    ],
    ["no hair styles", { hairStyles: [] }],
    ["hair styles without the chosen one", { hairStyles: ["curls"] }],
    ["an unknown hair style", { hairStyles: ["bob", 5] }],
    ["a text balance", { coins: "30" }],
    ["a fraction balance", { coins: 1.5 }],
    ["a negative balance", { coins: -1 }],
    ["a huge balance", { coins: 1_000_001 }],
    ["an empty balance", { coins: null }],
  ])("rejects %s", (_name, change) => {
    expect(parse({ ...record(), ...change })).toBeUndefined();
  });

  it("rejects a record that is too large", () => {
    const pad = "x".repeat(SAVE_LIMIT_BYTES);
    expect(parse({ ...record(), pad })).toBeUndefined();
  });
});

describe("fitsLimit", () => {
  it("counts bytes and not characters", () => {
    expect(fitsLimit("a".repeat(SAVE_LIMIT_BYTES))).toBe(true);
    expect(fitsLimit("a".repeat(SAVE_LIMIT_BYTES + 1))).toBe(false);
    expect(fitsLimit("ł".repeat(SAVE_LIMIT_BYTES / 2))).toBe(true);
    expect(fitsLimit("ł".repeat(SAVE_LIMIT_BYTES / 2 + 1))).toBe(false);
  });
});

describe("migration of an older record", () => {
  const older = {
    version: 0,
    look: { ...DEFAULT_LOOK, hairStyle: "waves" },
    coins: 12,
  };

  it("adds the free items and keeps the balance", () => {
    expect(parse(older)).toEqual({
      look: older.look,
      outfits: OUTFITS,
      hairStyles: ["waves"],
      coins: 12,
    });
  });

  it("does not give the coins again", () => {
    expect(parse({ ...older, coins: 0 })?.coins).toBe(0);
  });

  it("rejects an older record with an invalid look", () => {
    expect(parse({ ...older, look: null })).toBeUndefined();
    const look = { ...DEFAULT_LOOK, hairStyle: "x" };
    expect(parse({ ...older, look })).toBeUndefined();
  });
});
