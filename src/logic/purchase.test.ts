import { describe, expect, it } from "vitest";
import { canAfford, priceOf, purchase } from "./purchase";

const wallet = { coins: 2, owned: ["a"] };

describe("priceOf", () => {
  it("is free for an owned item and the price for a new item", () => {
    expect(priceOf(["a"], "a", 2)).toBe(0);
    expect(priceOf(["a"], "b", 2)).toBe(2);
  });
});

describe("canAfford", () => {
  it("accepts exact funds and rejects one coin less", () => {
    expect(canAfford({ coins: 2, owned: [] }, "b", 2)).toBe(true);
    expect(canAfford({ coins: 1, owned: [] }, "b", 2)).toBe(false);
  });

  it("accepts an owned item with no coins", () => {
    expect(canAfford({ coins: 0, owned: ["a"] }, "a", 2)).toBe(true);
  });
});

describe("purchase", () => {
  it("spends the exact balance down to 0 and adds the item", () => {
    expect(purchase(wallet, "b", 2)).toEqual({ coins: 0, owned: ["a", "b"] });
  });

  it("rejects a low balance and changes nothing", () => {
    expect(purchase({ coins: 1, owned: ["a"] }, "b", 2)).toBeUndefined();
    expect(wallet).toEqual({ coins: 2, owned: ["a"] });
  });

  it("does not charge twice for the same item", () => {
    const once = purchase(wallet, "b", 2);
    expect(once && purchase(once, "b", 2)).toBe(once);
  });

  it("does not charge for an owned item, even with 0 coins", () => {
    const empty = { coins: 0, owned: ["a"] };
    expect(purchase(empty, "a", 2)).toBe(empty);
  });
});
