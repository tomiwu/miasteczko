import { describe, expect, it } from "vitest";
import { createRandom, oneOf } from "./random";

describe("createRandom", () => {
  it("gives the same numbers for the same seed", () => {
    const a = createRandom(7);
    const b = createRandom(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("gives other numbers for another seed", () => {
    expect(createRandom(1)()).not.toBe(createRandom(2)());
  });

  it("stays from 0 up to, not including, 1", () => {
    const random = createRandom(3);
    for (let i = 0; i < 500; i++) {
      const value = random();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("oneOf", () => {
  it("returns a member of the list", () => {
    const random = createRandom(5);
    const list = ["a", "b", "c"];
    for (let i = 0; i < 20; i++) {
      expect(list).toContain(oneOf(random, list));
    }
  });
});
