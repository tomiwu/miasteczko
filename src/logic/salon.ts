import { HAIR_STYLE_PRICE } from "../config";
import { isValidChoice } from "../choices";
import type { Character } from "../draft";
import { priceOf, purchase } from "./purchase";

// The price of a hair style. A style that the player owns is free.
// Without a character nothing is owned.
export function hairPrice(
  character: Character | undefined,
  style: string,
): number {
  return priceOf(character?.hairStyles ?? [], style, HAIR_STYLE_PRICE);
}

// Returns the character with the new hair, in one change.
// A new style costs its price once. The style joins the owned styles.
// A color is free. An owned style is free.
// Returns undefined for an unknown choice or when the balance is too low.
export function withHair(
  character: Character,
  style: string,
  color: string,
): Character | undefined {
  const valid =
    isValidChoice("hairStyle", style) && isValidChoice("hairColor", color);
  const paid = purchase(
    { coins: character.coins, owned: character.hairStyles },
    style,
    HAIR_STYLE_PRICE,
  );
  if (!valid || !paid) {
    return undefined;
  }
  return {
    ...character,
    look: { ...character.look, hairStyle: style, hairColor: color },
    hairStyles: paid.owned,
    coins: paid.coins,
  };
}
