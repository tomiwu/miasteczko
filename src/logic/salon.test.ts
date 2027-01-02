import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK, HAIR_STYLES } from "../choices";
import { HAIR_STYLE_PRICE } from "../config";
import type { Character } from "../draft";
import { hairPrice, withHair } from "./salon";

const character: Character = {
  look: DEFAULT_LOOK,
  outfits: ["sweater"],
  hairStyles: ["ponytail", "bob"],
  parcels: [],
  coins: 7,
};

describe("hairPrice", () => {
  it("is free for each owned style and 2 coins for the other styles", () => {
    expect(HAIR_STYLE_PRICE).toBe(2);
    const prices = HAIR_STYLES.map(({ id }) => hairPrice(character, id));
    expect(prices).toEqual([0, 0, 2, 2, 2, 2]);
  });

  it("charges for every style when there is no character", () => {
    expect(hairPrice(undefined, "ponytail")).toBe(HAIR_STYLE_PRICE);
  });
});

describe("withHair", () => {
  it("changes the color of the owned style for free", () => {
    const next = withHair(character, "ponytail", "mint");
    expect(next?.look).toEqual({ ...DEFAULT_LOOK, hairColor: "mint" });
    expect(next?.coins).toBe(7);
    expect(next?.hairStyles).toEqual(character.hairStyles);
    expect(character.look).toEqual(DEFAULT_LOOK);
  });

  it("changes to another owned style", () => {
    expect(withHair(character, "bob", "pink")?.look.hairStyle).toBe("bob");
  });

  it("buys a new style for 2 coins and owns it", () => {
    const next = withHair(character, "curls", "mint");
    expect(next?.look.hairStyle).toBe("curls");
    expect(next?.coins).toBe(5);
    expect(next?.hairStyles).toEqual(["ponytail", "bob", "curls"]);
    expect(character.coins).toBe(7);
  });

  it("buys with exact funds and leaves 0 coins", () => {
    const next = withHair({ ...character, coins: 2 }, "curls", "pink");
    expect(next?.coins).toBe(0);
  });

  it("refuses a new style when the balance is too low", () => {
    expect(
      withHair({ ...character, coins: 1 }, "curls", "pink"),
    ).toBeUndefined();
  });

  it("does not charge twice for the same style", () => {
    const once = withHair(character, "curls", "pink") as Character;
    expect(withHair(once, "curls", "red")?.coins).toBe(5);
  });

  it("changes only the color of an owned style with 0 coins", () => {
    const next = withHair({ ...character, coins: 0 }, "bob", "red");
    expect(next?.coins).toBe(0);
    expect(next?.look.hairColor).toBe("red");
  });

  it("charges nothing for a color of a new style that fails to buy", () => {
    expect(
      withHair({ ...character, coins: 0 }, "curls", "red"),
    ).toBeUndefined();
  });

  it("refuses an unknown style or color", () => {
    expect(withHair(character, "ponytail", "green")).toBeUndefined();
    expect(withHair(character, "mohawk", "pink")).toBeUndefined();
  });
});
