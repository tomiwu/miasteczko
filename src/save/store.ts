import type { Character } from "../draft";
import { fitsLimit, parseSave, serializeSave } from "./record";

export const SAVE_KEY = "miasteczko.save";

// The part of localStorage that the game uses. Tests use a fake.
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

// "unreadable": the record is kept, and the game does not write.
// "unwritable": the game cannot use the storage. The player plays in memory.
export type Warning = "unreadable" | "unwritable";

export interface SaveStore {
  // Returns the saved character, or undefined when there is none to use.
  load(): Character | undefined;
  // Writes the character. A failure gives a warning. It does not throw.
  save(character: Character): void;
  // Removes an unreadable record. Call it only after the player confirms.
  reset(): void;
  warning(): Warning | undefined;
}

// Reading the property can throw when the browser blocks site storage.
export function browserStorage(
  host: { readonly localStorage: KeyValueStore } = globalThis,
): KeyValueStore | undefined {
  try {
    return host.localStorage;
  } catch {
    return undefined;
  }
}

function tryRead(storage: KeyValueStore): string | null | undefined {
  try {
    return storage.getItem(SAVE_KEY);
  } catch {
    return undefined;
  }
}

export function createSaveStore(storage: KeyValueStore | undefined): SaveStore {
  let warning: Warning | undefined = storage ? undefined : "unwritable";
  return {
    load() {
      if (!storage) {
        return undefined;
      }
      const text = tryRead(storage);
      if (typeof text !== "string") {
        // A null value means that there is no record. Undefined means a failure.
        warning = text === null ? undefined : "unwritable";
        return undefined;
      }
      const character = parseSave(text);
      warning = character ? undefined : "unreadable";
      return character;
    },
    save(character) {
      if (!storage || warning === "unreadable") {
        return;
      }
      try {
        const text = serializeSave(character);
        if (!fitsLimit(text)) {
          throw new RangeError("The save is too large.");
        }
        storage.setItem(SAVE_KEY, text);
        warning = undefined;
      } catch {
        warning = "unwritable";
      }
    },
    reset() {
      if (!storage || warning !== "unreadable") {
        return;
      }
      try {
        storage.removeItem(SAVE_KEY);
        warning = undefined;
      } catch {
        warning = "unwritable";
      }
    },
    warning: () => warning,
  };
}
