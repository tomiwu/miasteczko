import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK, EXTRA_OUTFITS, OUTFITS, SHOP_OUTFITS } from "../choices";
import { OUTFIT_PRICE } from "../config";
import type { Character } from "../draft";
import { outfitPrice, withOutfit } from "./wardrobe";

const character: Character = {
  look: DEFAULT_LOOK,
  outfits: OUTFITS.map(({ id }) => id),
  hairStyles: ["ponytail"],
  parcels: [],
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

  it("buys a new outfit for 4 coins and owns it", () => {
    const next = withOutfit(character, "hoodie");
    expect(next?.look.outfit).toBe("hoodie");
    expect(next?.coins).toBe(26);
    expect(next?.outfits).toEqual([...character.outfits, "hoodie"]);
    expect(character.coins).toBe(30);
  });

  it("buys with exact funds and leaves 0 coins", () => {
    const next = withOutfit({ ...character, coins: 4 }, "plaid");
    expect(next?.coins).toBe(0);
    expect(next?.look.outfit).toBe("plaid");
  });

  it("refuses a new outfit when the balance is too low", () => {
    expect(withOutfit({ ...character, coins: 3 }, "hoodie")).toBeUndefined();
  });

  it("does not charge twice and gives a free change to any owned outfit", () => {
    const once = withOutfit(character, "hoodie") as Character;
    const again = withOutfit(once, "hoodie") as Character;
    expect(again.coins).toBe(26);
    expect(again.outfits).toHaveLength(5);
    const back = withOutfit(again, "sweater") as Character;
    expect(back.coins).toBe(26);
    expect(withOutfit(back, "hoodie")?.coins).toBe(26);
  });

  it("refuses an unknown outfit", () => {
    expect(withOutfit(character, "cape")).toBeUndefined();
  });
});
