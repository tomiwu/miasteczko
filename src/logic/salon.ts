import { HAIR_STYLE_PRICE } from "../config";
import { isValidChoice } from "../choices";
import type { Character } from "../draft";

// The price of a hair style. A style that the player owns is free.
// Without a character nothing is owned.
export function hairPrice(
  character: Character | undefined,
  style: string,
): number {
  return character?.hairStyles.includes(style) ? 0 : HAIR_STYLE_PRICE;
}

// Returns the character with the new hair. The coins stay the same.
// Returns undefined for an unknown choice or a style that the player does not
// own. Buying is not available yet, so such a style stays in preview.
export function withHair(
  character: Character,
  style: string,
  color: string,
): Character | undefined {
  const valid =
    isValidChoice("hairStyle", style) && isValidChoice("hairColor", color);
  if (!valid || hairPrice(character, style) > 0) {
    return undefined;
  }
  return {
    ...character,
    look: { ...character.look, hairStyle: style, hairColor: color },
  };
}
