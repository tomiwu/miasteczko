import { START_COINS } from "./config";
import {
  DEFAULT_LOOK,
  OUTFITS,
  isValidChoice,
  withChoice,
  type Category,
  type Look,
} from "./choices";
import { withHair } from "./logic/salon";
import { withOutfit } from "./logic/wardrobe";

export interface Character {
  readonly look: Look;
  readonly outfits: readonly string[];
  readonly hairStyles: readonly string[];
  // IDs of the parcels that the player owns.
  readonly parcels: readonly string[];
  readonly coins: number;
}

export interface Draft {
  look(): Look;
  // Returns true when the choice is valid and applied.
  choose(category: Category, id: string): boolean;
  confirm(): Character;
  confirmed(): Character | undefined;
  // Changes the hair of the confirmed character. It is free for an owned style.
  // Returns undefined and changes nothing when the style is not owned.
  restyle(style: string, color: string): Character | undefined;
  // Puts the confirmed character in an outfit. It is free for an owned outfit.
  // A new outfit costs coins once. Returns undefined and changes nothing
  // when the balance is too low.
  wear(outfit: string): Character | undefined;
}

// The draft is a preview. Only confirm() changes the confirmed progress.
// A restored character is already confirmed. It gets no second grant.
export function createDraft(restored?: Character): Draft {
  let draft: Look = restored?.look ?? DEFAULT_LOOK;
  let confirmed: Character | undefined = restored;
  // Keeps a changed character. An undefined change keeps the old one.
  const keep = (next: Character | undefined): Character | undefined => {
    if (next) {
      confirmed = next;
      draft = next.look;
    }
    return next;
  };
  return {
    look: () => draft,
    choose(category: Category, id: string): boolean {
      // The creator offers the start outfits only. The shop sells the others.
      const sold = category === "outfit" && !OUTFITS.some((o) => o.id === id);
      if (confirmed || sold || !isValidChoice(category, id)) {
        return false;
      }
      draft = withChoice(draft, category, id);
      return true;
    },
    confirm(): Character {
      confirmed ??= {
        look: draft,
        outfits: OUTFITS.map(({ id }) => id),
        hairStyles: [draft.hairStyle],
        parcels: [],
        coins: START_COINS,
      };
      return confirmed;
    },
    confirmed: () => confirmed,
    restyle: (style, color) =>
      keep(confirmed && withHair(confirmed, style, color)),
    wear: (outfit) => keep(confirmed && withOutfit(confirmed, outfit)),
  };
}
