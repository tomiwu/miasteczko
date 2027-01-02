import { OUTFIT_PRICE } from "../config";
import type { Character } from "../draft";
import { priceOf } from "./purchase";

// The price of an outfit. An outfit that the player owns is free.
// Without a character nothing is owned.
export function outfitPrice(
  character: Character | undefined,
  id: string,
): number {
  return priceOf(character?.outfits ?? [], id, OUTFIT_PRICE);
}

// Returns the character in an owned outfit. It is free and it changes no coins.
// Returns undefined when the outfit is not owned. Buying comes later.
export function withOutfit(
  character: Character,
  id: string,
): Character | undefined {
  if (!character.outfits.includes(id)) {
    return undefined;
  }
  return { ...character, look: { ...character.look, outfit: id } };
}
