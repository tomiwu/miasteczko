import { STRINGS } from "./strings";

// Each option has a stable ID. The ID is the only value that a save can keep.
export interface Option {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  // A swatch color. Only skin tones and hair colors have one.
  readonly color?: number;
}

export interface SkinOption extends Option {
  readonly color: number;
}

export interface HairColorOption extends Option {
  readonly color: number;
}

export type Category = keyof Look;

// A look holds one option ID for each category.
export interface Look {
  readonly name: string;
  readonly skin: string;
  readonly eyes: string;
  readonly hairStyle: string;
  readonly hairColor: string;
  readonly outfit: string;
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

// The six shapes come from docs/concept/variants.png.
export const HAIR_STYLES: NonEmpty<Option> = [
  { id: "ponytail", label: STRINGS.hairStyles.ponytail, icon: "↝" },
  { id: "bob", label: STRINGS.hairStyles.bob, icon: "▼" },
  { id: "waves", label: STRINGS.hairStyles.waves, icon: "∿" },
  { id: "buns", label: STRINGS.hairStyles.buns, icon: "◉◉" },
  { id: "braids", label: STRINGS.hairStyles.braids, icon: "≋" },
  { id: "curls", label: STRINGS.hairStyles.curls, icon: "@" },
];

// The PRD asks for exactly eight colors. The image shows only six swatches.
export const HAIR_COLORS: NonEmpty<HairColorOption> = [
  { id: "pink", label: STRINGS.hairColors.pink, icon: "", color: 0xf7a8c8 },
  { id: "purple", label: STRINGS.hairColors.purple, icon: "", color: 0xb69be6 },
  { id: "blonde", label: STRINGS.hairColors.blonde, icon: "", color: 0xf2d08a },
  { id: "brown", label: STRINGS.hairColors.brown, icon: "", color: 0x8a5a3c },
  { id: "blue", label: STRINGS.hairColors.blue, icon: "", color: 0x86aee8 },
  { id: "black", label: STRINGS.hairColors.black, icon: "", color: 0x3a3340 },
  { id: "red", label: STRINGS.hairColors.red, icon: "", color: 0xe0524f },
  { id: "mint", label: STRINGS.hairColors.mint, icon: "", color: 0x8fdcbc },
];

// The four start outfits. The player owns them from the first confirmation.
export const OUTFITS = [
  { id: "sweater", ...STRINGS.outfits.sweater },
  { id: "sports", ...STRINGS.outfits.sports },
  { id: "dress", ...STRINGS.outfits.dress },
  { id: "overalls", ...STRINGS.outfits.overalls },
] as const;

// The four outfits that only the shop sells.
export const EXTRA_OUTFITS = [
  { id: "stripes", ...STRINGS.extraOutfits.stripes },
  { id: "hoodie", ...STRINGS.extraOutfits.hoodie },
  { id: "plaid", ...STRINGS.extraOutfits.plaid },
  { id: "raincoat", ...STRINGS.extraOutfits.raincoat },
] as const;

export const SHOP_OUTFITS = [...OUTFITS, ...EXTRA_OUTFITS] as const;

const OPTIONS: Record<Category, NonEmpty<Option>> = {
  name: NAMES,
  skin: SKIN_TONES,
  eyes: EYES,
  hairStyle: HAIR_STYLES,
  hairColor: HAIR_COLORS,
  outfit: SHOP_OUTFITS,
};

export const DEFAULT_LOOK: Look = {
  name: NAMES[0].id,
  skin: SKIN_TONES[0].id,
  eyes: EYES[0].id,
  hairStyle: HAIR_STYLES[0].id,
  hairColor: HAIR_COLORS[0].id,
  outfit: OUTFITS[0].id,
};

export function optionsOf(category: Category): NonEmpty<Option> {
  return OPTIONS[category];
}

// Returns the option with this ID, or the first option when the ID is unknown.
export function pick<T extends NonEmpty<Option>>(
  list: T,
  id: string,
): T[number] {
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
