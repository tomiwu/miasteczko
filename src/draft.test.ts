import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK } from "./choices";
import { createDraft } from "./draft";

describe("createDraft", () => {
  it("starts with the default look and no confirmed look", () => {
    const draft = createDraft();
    expect(draft.look()).toEqual(DEFAULT_LOOK);
    expect(draft.confirmed()).toBeUndefined();
  });

  it("keeps the other choices when one value changes", () => {
    const draft = createDraft();
    expect(draft.choose("name", "cloud")).toBe(true);
    expect(draft.choose("skin", "deep")).toBe(true);
    expect(draft.choose("eyes", "happy")).toBe(true);
    expect(draft.choose("eyes", "sparkle")).toBe(true);
    expect(draft.look()).toEqual({
      ...DEFAULT_LOOK,
      name: "cloud",
      skin: "deep",
      eyes: "sparkle",
    });
  });

  it("ignores an invalid ID", () => {
    const draft = createDraft();
    draft.choose("skin", "warm");
    expect(draft.choose("skin", "purple")).toBe(false);
    expect(draft.choose("hair" as never, "warm")).toBe(false);
    expect(draft.look()).toEqual({ ...DEFAULT_LOOK, skin: "warm" });
  });

  it("confirms once and keeps all four free outfits", () => {
    const draft = createDraft();
    draft.choose("eyes", "happy");
    draft.choose("outfit", "overalls");
    expect(draft.confirmed()).toBeUndefined();
    const character = draft.confirm();
    expect(character.look).toEqual({
      ...DEFAULT_LOOK,
      eyes: "happy",
      outfit: "overalls",
    });
    expect(character.outfits).toEqual([
      "sweater",
      "sports",
      "dress",
      "overalls",
    ]);
    expect(draft.choose("outfit", "dress")).toBe(false);
    expect(draft.confirm()).toBe(character);
    expect(draft.confirmed()).toBe(character);
    expect(draft.look()).toEqual(character.look);
  });
});
