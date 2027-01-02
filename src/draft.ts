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

export interface Character {
  readonly look: Look;
  readonly outfits: readonly string[];
  readonly hairStyles: readonly string[];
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
}

// The draft is a preview. Only confirm() changes the confirmed progress.
// A restored character is already confirmed. It gets no second grant.
export function createDraft(restored?: Character): Draft {
  let draft: Look = restored?.look ?? DEFAULT_LOOK;
  let confirmed: Character | undefined = restored;
  return {
    look: () => draft,
    choose(category: Category, id: string): boolean {
      if (confirmed || !isValidChoice(category, id)) {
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
        coins: START_COINS,
      };
      return confirmed;
    },
    confirmed: () => confirmed,
    restyle(style: string, color: string): Character | undefined {
      const next = confirmed && withHair(confirmed, style, color);
      if (next) {
        confirmed = next;
        draft = next.look;
      }
      return next;
    },
  };
}
