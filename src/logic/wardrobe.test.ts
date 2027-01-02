import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK, EXTRA_OUTFITS, OUTFITS, SHOP_OUTFITS } from "../choices";
import { OUTFIT_PRICE } from "../config";
import type { Character } from "../draft";
import { outfitPrice, withOutfit } from "./wardrobe";

const character: Character = {
  look: DEFAULT_LOOK,
  outfits: OUTFITS.map(({ id }) => id),
  hairStyles: ["ponytail"],
  coins: 30,
};

describe("outfitPrice", () => {
  it("is free for the four start outfits and 4 coins for the four extra ones", () => {
    expect(OUTFIT_PRICE).toBe(4);
    const prices = SHOP_OUTFITS.map(({ id }) => outfitPrice(character, id));
    expect(prices).toEqual([0, 0, 0, 0, 4, 4, 4, 4]);
    expect(EXTRA_OUTFITS).toHaveLength(4);
  });

  it("is free for an extra outfit that the player owns", () => {
    const owner = { ...character, outfits: [...character.outfits, "hoodie"] };
    expect(outfitPrice(owner, "hoodie")).toBe(0);
    expect(outfitPrice(owner, "plaid")).toBe(4);
  });

  it("charges for every outfit when there is no character", () => {
    expect(outfitPrice(undefined, "sweater")).toBe(OUTFIT_PRICE);
  });
});

describe("withOutfit", () => {
  it("wears an owned outfit for free and keeps the rest", () => {
    const next = withOutfit(character, "dress");
    expect(next?.look).toEqual({ ...DEFAULT_LOOK, outfit: "dress" });
    expect(next?.coins).toBe(30);
    expect(next?.outfits).toBe(character.outfits);
    expect(character.look.outfit).toBe("sweater");
  });

  it("wears an owned outfit with 0 coins", () => {
    const next = withOutfit({ ...character, coins: 0 }, "sports");
    expect(next?.look.outfit).toBe("sports");
    expect(next?.coins).toBe(0);
  });

  it("refuses an outfit that the player does not own", () => {
    expect(withOutfit(character, "hoodie")).toBeUndefined();
    expect(withOutfit(character, "cape")).toBeUndefined();
  });
});
