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
    expect(character.hairStyles).toEqual(["ponytail"]);
    expect(character.coins).toBe(30);
    expect(draft.choose("outfit", "dress")).toBe(false);
    expect(draft.confirm()).toBe(character);
    expect(draft.confirmed()).toBe(character);
    expect(draft.look()).toEqual(character.look);
  });
});

describe("createDraft with a save", () => {
  it("gives the coins once when the player confirms again", () => {
    const draft = createDraft();
    draft.choose("hairStyle", "braids");
    const first = draft.confirm();
    expect(first.hairStyles).toEqual(["braids"]);
    expect(draft.confirm().coins).toBe(30);
    expect(draft.choose("hairStyle", "bob")).toBe(false);
    expect(draft.confirm()).toBe(first);
  });

  it("restores a character without a second grant", () => {
    const saved = {
      look: { ...DEFAULT_LOOK, hairStyle: "curls" },
      outfits: ["sweater", "sports", "dress", "overalls"],
      hairStyles: ["curls"],
      parcels: [],
      coins: 4,
    };
    const draft = createDraft(saved);
    expect(draft.look()).toEqual(saved.look);
    expect(draft.confirmed()).toBe(saved);
    expect(draft.confirm().coins).toBe(4);
    expect(draft.choose("eyes", "happy")).toBe(false);
  });
});

describe("restyle", () => {
  const saved = {
    look: { ...DEFAULT_LOOK, hairStyle: "curls" },
    outfits: ["sweater", "sports", "dress", "overalls"],
    hairStyles: ["curls"],
    parcels: [],
    coins: 4,
  };

  it("changes the color of the owned style and keeps the coins", () => {
    const draft = createDraft(saved);
    const next = draft.restyle("curls", "mint");
    expect(next?.look.hairColor).toBe("mint");
    expect(next?.coins).toBe(4);
    expect(draft.confirmed()).toBe(next);
    expect(draft.look()).toEqual(next?.look);
    expect(draft.confirm()).toBe(next);
  });

  it("buys a new style once and keeps the whole result", () => {
    const draft = createDraft(saved);
    const next = draft.restyle("bob", "mint");
    expect(next).toMatchObject({
      coins: 2,
      hairStyles: ["curls", "bob"],
      parcels: [],
      look: { hairStyle: "bob", hairColor: "mint" },
    });
    expect(draft.confirmed()).toBe(next);
    expect(draft.look()).toEqual(next?.look);
    expect(draft.restyle("bob", "red")?.coins).toBe(2);
  });

  it("keeps the character when the balance is too low", () => {
    const poor = { ...saved, coins: 1 };
    const draft = createDraft(poor);
    expect(draft.restyle("bob", "mint")).toBeUndefined();
    expect(draft.confirmed()).toBe(poor);
    expect(draft.look()).toEqual(poor.look);
  });

  it("does nothing before the first confirmation", () => {
    const draft = createDraft();
    expect(draft.restyle("ponytail", "mint")).toBeUndefined();
    expect(draft.look()).toEqual(DEFAULT_LOOK);
  });
});

describe("wear", () => {
  const saved = {
    look: DEFAULT_LOOK,
    outfits: ["sweater", "sports", "dress", "overalls", "plaid"],
    hairStyles: ["ponytail"],
    parcels: [],
    coins: 4,
  };

  it("puts on an owned outfit for free and keeps the rest", () => {
    const draft = createDraft(saved);
    const next = draft.wear("plaid");
    expect(next?.look.outfit).toBe("plaid");
    expect(next?.coins).toBe(4);
    expect(draft.confirmed()).toBe(next);
    expect(draft.look()).toEqual(next?.look);
    expect(draft.wear("sports")?.look.outfit).toBe("sports");
  });

  it("buys a new outfit once and keeps the balance after a second wear", () => {
    const draft = createDraft(saved);
    expect(draft.wear("hoodie")?.coins).toBe(0);
    expect(draft.wear("hoodie")?.coins).toBe(0);
    expect(draft.confirmed()?.outfits).toContain("hoodie");
    expect(draft.look().outfit).toBe("hoodie");
  });

  it("keeps the character when the balance is too low", () => {
    const poor = { ...saved, coins: 3 };
    const draft = createDraft(poor);
    expect(draft.wear("hoodie")).toBeUndefined();
    expect(draft.confirmed()).toBe(poor);
    expect(draft.look()).toEqual(poor.look);
  });

  it("does nothing before the first confirmation", () => {
    const draft = createDraft();
    expect(draft.wear("sweater")).toBeUndefined();
    expect(draft.look()).toEqual(DEFAULT_LOOK);
  });

  it("does not let the creator choose an outfit that the shop sells", () => {
    const draft = createDraft();
    expect(draft.choose("outfit", "hoodie")).toBe(false);
    expect(draft.look().outfit).toBe("sweater");
    expect(draft.choose("outfit", "dress")).toBe(true);
    expect(draft.confirm().outfits).not.toContain("hoodie");
  });
});
