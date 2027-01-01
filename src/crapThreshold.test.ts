import { describe, expect, it } from "vitest";
import { evaluateCrapEntries, STRICT_CRAP_LIMIT } from "./crapThreshold";

describe("evaluateCrapEntries", () => {
  it("passes when every unrounded score is strictly below 6", () => {
    const result = evaluateCrapEntries([
      { file: "src/a.ts", name: "nearLimit", crap: 5.9999, coverage: 100 },
    ]);
    expect(STRICT_CRAP_LIMIT).toBe(6);
    expect(result.ok).toBe(true);
    expect(result.offenders).toHaveLength(0);
    expect(result.missingCoverage).toHaveLength(0);
  });

  it("fails when an unrounded score is exactly 6", () => {
    const result = evaluateCrapEntries([
      { file: "src/a.ts", name: "atLimit", crap: 6, coverage: 100 },
    ]);
    expect(result.ok).toBe(false);
    expect(result.offenders).toHaveLength(1);
  });

  it("fails when an unrounded score is above 6", () => {
    const result = evaluateCrapEntries([
      { file: "src/a.ts", name: "aboveLimit", crap: 6.0001, coverage: 80 },
    ]);
    expect(result.ok).toBe(false);
    expect(result.offenders).toHaveLength(1);
  });

  it("fails when coverage data is missing or empty", () => {
    const missing = evaluateCrapEntries([
      { file: "src/a.ts", name: "noCov", crap: 2, coverage: undefined },
    ]);
    expect(missing.ok).toBe(false);
    expect(missing.missingCoverage).toHaveLength(1);

    const empty = evaluateCrapEntries([]);
    expect(empty.ok).toBe(false);
  });
});
