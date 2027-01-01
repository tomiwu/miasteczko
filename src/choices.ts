import { STRINGS } from "./strings";

// Each option has a stable ID. The ID is the only value that a save can keep.
export interface Option {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  // A swatch color. Only skin tones have one.
  readonly color?: number;
}

export interface SkinOption extends Option {
  readonly color: number;
}

export type Category = "name" | "skin" | "eyes";

// A look holds one option ID for each category.
export interface Look {
  readonly name: string;
  readonly skin: string;
  readonly eyes: string;
}

export type NonEmpty<T> = readonly [T, ...T[]];

// Names are invented. The player cannot type a name.
export const NAMES: NonEmpty<Option> = [
  { id: "star", label: STRINGS.names.star, icon: "★" },
  { id: "berry", label: STRINGS.names.berry, icon: "♥" },
  { id: "cloud", label: STRINGS.names.cloud, icon: "☁" },
  { id: "butterfly", label: STRINGS.names.butterfly, icon: "✿" },
  { id: "bubble", label: STRINGS.names.bubble, icon: "○" },
  { id: "cherry", label: STRINGS.names.cherry, icon: "●" },
];

export const SKIN_TONES: NonEmpty<SkinOption> = [
  { id: "light", label: STRINGS.skinTones.light, icon: "", color: 0xffdcc8 },
  { id: "warm", label: STRINGS.skinTones.warm, icon: "", color: 0xf2bf8f },
  { id: "brown", label: STRINGS.skinTones.brown, icon: "", color: 0xc48a5c },
  { id: "deep", label: STRINGS.skinTones.deep, icon: "", color: 0x8a5a3c },
];

export const EYES: NonEmpty<Option> = [
  { id: "round", label: STRINGS.eyes.round, icon: "●" },
  { id: "sparkle", label: STRINGS.eyes.sparkle, icon: "★" },
  { id: "happy", label: STRINGS.eyes.happy, icon: "◠" },
];

const OPTIONS: Record<Category, NonEmpty<Option>> = {
  name: NAMES,
  skin: SKIN_TONES,
  eyes: EYES,
};

export const DEFAULT_LOOK: Look = {
  name: NAMES[0].id,
  skin: SKIN_TONES[0].id,
  eyes: EYES[0].id,
};

export function optionsOf(category: Category): NonEmpty<Option> {
  return OPTIONS[category];
}

// Returns the option with this ID, or the first option when the ID is unknown.
export function pick<T extends Option>(list: NonEmpty<T>, id: string): T {
  return list.find((option) => option.id === id) ?? list[0];
}

export function isValidChoice(category: unknown, id: unknown): boolean {
  return (
    typeof category === "string" &&
    typeof id === "string" &&
    Object.hasOwn(OPTIONS, category) &&
    OPTIONS[category as Category].some((option) => option.id === id)
  );
}

// Returns a new look with one changed value.
// An invalid category or ID gives back the same look.
export function withChoice(look: Look, category: Category, id: string): Look {
  return isValidChoice(category, id) ? { ...look, [category]: id } : look;
}
