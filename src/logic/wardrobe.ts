import { OUTFIT_PRICE } from "../config";
import { isValidChoice } from "../choices";
import type { Character } from "../draft";
import { priceOf, purchase } from "./purchase";

// The price of an outfit. An outfit that the player owns is free.
// Without a character nothing is owned.
export function outfitPrice(
  character: Character | undefined,
  id: string,
): number {
  return priceOf(character?.outfits ?? [], id, OUTFIT_PRICE);
}

// Returns the character in the outfit, in one change.
// A new outfit costs its price once. The outfit joins the owned outfits.
// An owned outfit is free.
// Returns undefined for an unknown outfit or when the balance is too low.
export function withOutfit(
  character: Character,
  id: string,
): Character | undefined {
  const paid = purchase(
    { coins: character.coins, owned: character.outfits },
    id,
    OUTFIT_PRICE,
  );
  if (!isValidChoice("outfit", id) || !paid) {
    return undefined;
  }
  return {
    ...character,
    look: { ...character.look, outfit: id },
    outfits: paid.owned,
    coins: paid.coins,
  };
}
