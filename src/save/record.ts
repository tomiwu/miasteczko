import {
  DEFAULT_LOOK,
  OUTFITS,
  isValidChoice,
  type Category,
  type Look,
} from "../choices";
import type { Character } from "../draft";
import { TOWN } from "../logic/townMap";

// Version 1 is the first record that the game writes.
// Version 2 adds the IDs of the parcels that the player owns.
export const SAVE_VERSION = 2;
export const SAVE_LIMIT_BYTES = 64 * 1024;
const MAX_COINS = 1_000_000;

type Raw = Record<string, unknown>;

const CATEGORIES = Object.keys(DEFAULT_LOOK) as Category[];

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function fitsLimit(text: string): boolean {
  return new TextEncoder().encode(text).length <= SAVE_LIMIT_BYTES;
}

export function serializeSave(character: Character): string {
  return JSON.stringify({ version: SAVE_VERSION, ...character });
}

// Version 0 was a test record from before the release.
// It had a look and coins only. The outfits and the hair style were free.
function fromVersion0(record: Raw): Raw {
  const look = isRecord(record["look"]) ? record["look"] : {};
  return {
    ...record,
    version: 1,
    outfits: OUTFITS.map(({ id }) => id),
    hairStyles: [look["hairStyle"]],
  };
}

// A record from version 1 has no parcels. The player owns none.
function fromVersion1(record: Raw): Raw {
  return { ...record, version: 2, parcels: [] };
}

// Each step moves a record up by one version. It never changes the coins.
const MIGRATIONS: Readonly<Record<number, (record: Raw) => Raw>> = {
  0: fromVersion0,
  1: fromVersion1,
};

// Returns undefined when a step is missing.
function runMigrations(record: Raw, from: number): Raw | undefined {
  let current: Raw | undefined = record;
  for (let v = from; current && v < SAVE_VERSION; v += 1) {
    current = MIGRATIONS[v]?.(current);
  }
  return current;
}

function migrate(raw: unknown): Raw | undefined {
  if (!isRecord(raw) || !Number.isInteger(raw["version"])) {
    return undefined;
  }
  const record = runMigrations(raw, raw["version"] as number);
  return record?.["version"] === SAVE_VERSION ? record : undefined;
}

function readLook(value: unknown): Look | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  if (
    !CATEGORIES.every((category) => isValidChoice(category, value[category]))
  ) {
    return undefined;
  }
  return Object.fromEntries(
    CATEGORIES.map((category) => [category, value[category]]),
  ) as unknown as Look;
}

// A list of owned IDs. It must hold only known IDs and the chosen one.
function readOwned(
  value: unknown,
  category: Category,
  chosen: string,
): string[] | undefined {
  if (!Array.isArray(value) || !value.includes(chosen)) {
    return undefined;
  }
  const known = value.every((id) => isValidChoice(category, id));
  return known ? [...new Set<string>(value)] : undefined;
}

const PARCEL_IDS: ReadonlySet<string> = new Set(TOWN.parcels.map((p) => p.id));

// A list of owned parcel IDs. Each ID must be text. An ID that is not on the
// town map any more is ignored, because a later map can remove a parcel.
function readParcels(value: unknown): string[] | undefined {
  const text =
    Array.isArray(value) && value.every((id) => typeof id === "string");
  return text
    ? [...new Set<string>(value)].filter((id) => PARCEL_IDS.has(id))
    : undefined;
}

function readCoins(value: unknown): number | undefined {
  const valid = Number.isInteger(value) && (value as number) >= 0;
  return valid && (value as number) <= MAX_COINS
    ? (value as number)
    : undefined;
}

// The owned outfits and hair styles. Each list holds the chosen item.
function readItems(record: Raw, look: Look) {
  const outfits = readOwned(record["outfits"], "outfit", look.outfit);
  const styles = readOwned(record["hairStyles"], "hairStyle", look.hairStyle);
  return outfits && styles ? { outfits, hairStyles: styles } : undefined;
}

function readRest(record: Raw) {
  const parcels = readParcels(record["parcels"]);
  const coins = readCoins(record["coins"]);
  return parcels && coins !== undefined ? { parcels, coins } : undefined;
}

function readCharacter(record: Raw): Character | undefined {
  const look = readLook(record["look"]);
  const items = look && readItems(record, look);
  const rest = readRest(record);
  return look && items && rest && { look, ...items, ...rest };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// Returns the character, or undefined when the text is not a known record.
export function parseSave(text: string): Character | undefined {
  if (!fitsLimit(text)) {
    return undefined;
  }
  const record = migrate(parseJson(text));
  return record && readCharacter(record);
}
