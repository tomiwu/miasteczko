import type { Look } from "../choices";

export type Animation = "idle" | "walk" | "wave";

// The emoji that a bubble can show. A bubble never shows text.
export const EMOTES = ["heart", "star"] as const;
export type Emote = (typeof EMOTES)[number];

// Any character in the town that is not the player.
// A townsperson uses it now. A real player can use it later.
// The renderer reads this entity and nothing else.
export interface OtherCharacter {
  readonly id: string;
  x: number;
  z: number;
  // The facing vector is (sin heading, cos heading).
  heading: number;
  look: Look;
  animation: Animation;
  // The emoji in the bubble above the head, or null.
  emote: Emote | null;
}
