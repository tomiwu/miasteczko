import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK, HAIR_STYLES } from "../choices";
import { HAIR_STYLE_PRICE } from "../config";
import type { Character } from "../draft";
import { hairPrice, withHair } from "./salon";

const character: Character = {
  look: DEFAULT_LOOK,
  outfits: ["sweater"],
  hairStyles: ["ponytail", "bob"],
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

  it("refuses a style that the player does not own", () => {
    expect(withHair(character, "curls", "pink")).toBeUndefined();
  });

  it("refuses an unknown style or color", () => {
    expect(withHair(character, "ponytail", "green")).toBeUndefined();
    expect(withHair(character, "mohawk", "pink")).toBeUndefined();
  });
});
