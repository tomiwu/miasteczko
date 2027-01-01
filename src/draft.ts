import {
  DEFAULT_LOOK,
  OUTFITS,
  isValidChoice,
  withChoice,
  type Category,
  type Look,
} from "./choices";

export interface Character {
  readonly look: Look;
  readonly outfits: readonly string[];
}

export interface Draft {
  look(): Look;
  // Returns true when the choice is valid and applied.
  choose(category: Category, id: string): boolean;
  confirm(): Character;
  confirmed(): Character | undefined;
}

// The draft is a preview. Only confirm() changes the confirmed progress.
export function createDraft(): Draft {
  let draft: Look = DEFAULT_LOOK;
  let confirmed: Character | undefined;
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
      confirmed ??= { look: draft, outfits: OUTFITS.map(({ id }) => id) };
      return confirmed;
    },
    confirmed: () => confirmed,
  };
}
