import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK } from "./choices";
import { createDraft } from "./draft";

describe("createDraft", () => {
  it("starts with the default look and no confirmed look", () => {
    const draft = createDraft();
    expect(draft.look()).toEqual(DEFAULT_LOOK);
    expect(draft.confirmed()).toBeUndefined();
  });

  it("keeps the other choices when one value changes", () => {
    const draft = createDraft();
    expect(draft.choose("name", "cloud")).toBe(true);
    expect(draft.choose("skin", "deep")).toBe(true);
    expect(draft.choose("eyes", "happy")).toBe(true);
    expect(draft.choose("eyes", "sparkle")).toBe(true);
    expect(draft.look()).toEqual({
      ...DEFAULT_LOOK,
      name: "cloud",
      skin: "deep",
      eyes: "sparkle",
    });
  });

  it("ignores an invalid ID", () => {
    const draft = createDraft();
    draft.choose("skin", "warm");
    expect(draft.choose("skin", "purple")).toBe(false);
    expect(draft.choose("hair" as never, "warm")).toBe(false);
    expect(draft.look()).toEqual({ ...DEFAULT_LOOK, skin: "warm" });
  });

  it("does not change the confirmed look until confirm is called", () => {
    const draft = createDraft();
    draft.choose("eyes", "happy");
    draft.confirm();
    expect(draft.confirmed()).toEqual({ ...DEFAULT_LOOK, eyes: "happy" });
    draft.choose("eyes", "sparkle");
    draft.choose("skin", "brown");
    expect(draft.confirmed()).toEqual({ ...DEFAULT_LOOK, eyes: "happy" });
    expect(draft.look().eyes).toBe("sparkle");
    draft.confirm();
    expect(draft.confirmed()).toEqual(draft.look());
  });
});
