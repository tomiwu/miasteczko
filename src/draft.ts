import {
  DEFAULT_LOOK,
  isValidChoice,
  withChoice,
  type Category,
  type Look,
} from "./choices";

export interface Draft {
  look(): Look;
  // Returns true when the choice is valid and applied.
  choose(category: Category, id: string): boolean;
  // Copies the draft into the confirmed progress.
  confirm(): void;
  // Returns the confirmed look, or undefined before the first confirmation.
  confirmed(): Look | undefined;
}

// The draft is a preview. Only confirm() changes the confirmed progress.
export function createDraft(): Draft {
  let draft: Look = DEFAULT_LOOK;
  let confirmed: Look | undefined;
  return {
    look: () => draft,
    choose(category: Category, id: string): boolean {
      if (!isValidChoice(category, id)) {
        return false;
      }
      draft = withChoice(draft, category, id);
      return true;
    },
    confirm(): void {
      confirmed = draft;
    },
    confirmed: () => confirmed,
  };
}
