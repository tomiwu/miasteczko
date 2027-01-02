import { describe, expect, it, vi } from "vitest";
import { DEFAULT_LOOK } from "../choices";
import { createDraft, type Character } from "../draft";
import { SAVE_LIMIT_BYTES, serializeSave } from "./record";
import {
  SAVE_KEY,
  browserStorage,
  createSaveStore,
  type KeyValueStore,
} from "./store";

// An in-memory storage. A test can make each call fail.
function fakeStorage(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(SAVE_KEY, initial);
  const fail = { get: false, set: false, remove: false };
  const storage: KeyValueStore = {
    getItem(key) {
      if (fail.get) throw new DOMException("denied", "SecurityError");
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      if (fail.set) throw new DOMException("full", "QuotaExceededError");
      data.set(key, value);
    },
    removeItem(key) {
      if (fail.remove) throw new DOMException("denied", "SecurityError");
      data.delete(key);
    },
  };
  return { storage, data, fail };
}

const confirmed = (): Character => createDraft().confirm();

describe("createSaveStore", () => {
  it("loads nothing from an empty storage and shows no warning", () => {
    const { storage } = fakeStorage();
    const store = createSaveStore(storage);
    expect(store.load()).toBeUndefined();
    expect(store.warning()).toBeUndefined();
  });

  it("saves a confirmed character and restores it on two reloads", () => {
    const { storage, data } = fakeStorage();
    const first = createSaveStore(storage);
    const draft = createDraft(first.load());
    draft.choose("hairStyle", "buns");
    first.save(draft.confirm());
    const written = data.get(SAVE_KEY);
    for (let reload = 0; reload < 2; reload += 1) {
      const store = createSaveStore(storage);
      const again = createDraft(store.load());
      expect(again.confirmed()?.coins).toBe(30);
      expect(again.confirmed()?.hairStyles).toEqual(["buns"]);
      // The player confirms again. The coins stay the same.
      store.save(again.confirm());
      expect(data.get(SAVE_KEY)).toBe(written);
      expect(store.warning()).toBeUndefined();
    }
  });

  it("does not write before the first confirmation", () => {
    const { storage, data } = fakeStorage();
    const setItem = vi.spyOn(storage, "setItem");
    const store = createSaveStore(storage);
    createDraft(store.load()).choose("eyes", "happy");
    expect(setItem).not.toHaveBeenCalled();
    expect(data.size).toBe(0);
  });

  it("migrates an older record and writes the new version on save", () => {
    const older = JSON.stringify({ version: 0, look: DEFAULT_LOOK, coins: 9 });
    const { storage, data } = fakeStorage(older);
    const store = createSaveStore(storage);
    const loaded = store.load();
    expect(loaded?.coins).toBe(9);
    expect(data.get(SAVE_KEY)).toBe(older);
    store.save(createDraft(loaded).confirm());
    expect(JSON.parse(data.get(SAVE_KEY) ?? "{}")).toMatchObject({
      version: 1,
      coins: 9,
    });
  });

  it.each([
    ["invalid JSON", "{oops"],
    ["an unknown version", JSON.stringify({ version: 99, coins: 1 })],
    ["invalid values", JSON.stringify({ version: 1, coins: -5 })],
    ["a record that is too large", "x".repeat(SAVE_LIMIT_BYTES + 1)],
  ])("keeps a record with %s until the player resets", (_name, text) => {
    const { storage, data } = fakeStorage(text);
    const store = createSaveStore(storage);
    expect(store.load()).toBeUndefined();
    expect(store.warning()).toBe("unreadable");
    // The game plays in memory. It does not overwrite the record.
    store.save(confirmed());
    expect(data.get(SAVE_KEY)).toBe(text);
    expect(store.warning()).toBe("unreadable");
    store.reset();
    expect(data.has(SAVE_KEY)).toBe(false);
    expect(store.warning()).toBeUndefined();
    store.save(confirmed());
    expect(data.get(SAVE_KEY)).toBe(serializeSave(confirmed()));
  });

  it("does not remove a valid save when reset is called", () => {
    const text = serializeSave(confirmed());
    const { storage, data } = fakeStorage(text);
    const store = createSaveStore(storage);
    expect(store.load()).toEqual(confirmed());
    store.reset();
    expect(data.get(SAVE_KEY)).toBe(text);
  });

  it("warns and plays in memory when reading fails", () => {
    const { storage, fail } = fakeStorage();
    fail.get = true;
    const store = createSaveStore(storage);
    expect(store.load()).toBeUndefined();
    expect(store.warning()).toBe("unwritable");
  });

  it("warns and plays in memory when the storage is full", () => {
    const { storage, data, fail } = fakeStorage();
    fail.set = true;
    const store = createSaveStore(storage);
    store.load();
    expect(() => store.save(confirmed())).not.toThrow();
    expect(store.warning()).toBe("unwritable");
    expect(data.size).toBe(0);
    // The warning goes away when a later save works.
    fail.set = false;
    store.save(confirmed());
    expect(store.warning()).toBeUndefined();
    expect(data.size).toBe(1);
  });

  it("does not write a record above the limit", () => {
    const { storage, data } = fakeStorage();
    const store = createSaveStore(storage);
    const huge = {
      ...confirmed(),
      outfits: Array.from({ length: SAVE_LIMIT_BYTES }, () => "sweater"),
    };
    store.save(huge);
    expect(store.warning()).toBe("unwritable");
    expect(data.size).toBe(0);
  });

  it("keeps a warning when the reset fails", () => {
    const { storage, data, fail } = fakeStorage("{oops");
    fail.remove = true;
    const store = createSaveStore(storage);
    store.load();
    store.reset();
    expect(store.warning()).toBe("unwritable");
    expect(data.get(SAVE_KEY)).toBe("{oops");
  });

  it("warns when the browser gives no storage", () => {
    const store = createSaveStore(undefined);
    expect(store.warning()).toBe("unwritable");
    expect(store.load()).toBeUndefined();
    expect(() => store.save(confirmed())).not.toThrow();
    expect(() => store.reset()).not.toThrow();
    expect(store.warning()).toBe("unwritable");
  });
});

describe("browserStorage", () => {
  it("returns the storage of the browser", () => {
    const { storage } = fakeStorage();
    expect(browserStorage({ localStorage: storage })).toBe(storage);
  });

  it("returns nothing when the browser blocks the storage", () => {
    const blocked = {
      get localStorage(): KeyValueStore {
        throw new DOMException("blocked", "SecurityError");
      },
    };
    expect(browserStorage(blocked)).toBeUndefined();
  });

  it("uses the global storage by default", () => {
    expect(browserStorage()).toBe(globalThis.localStorage);
  });
});
