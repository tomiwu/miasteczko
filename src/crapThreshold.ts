export interface CrapFunctionEntry {
  readonly file: string;
  readonly name: string;
  readonly crap: number;
  readonly coverage?: number | null;
}

export interface CrapEvaluation {
  readonly ok: boolean;
  readonly offenders: readonly CrapFunctionEntry[];
  readonly missingCoverage: readonly CrapFunctionEntry[];
}

export const STRICT_CRAP_LIMIT = 6;

export function isCoverageMissing(
  coverage: number | null | undefined,
): boolean {
  return typeof coverage !== "number" || Number.isNaN(coverage);
}

export function exceedsCrapLimit(
  crap: number,
  limit: number = STRICT_CRAP_LIMIT,
): boolean {
  return !Number.isFinite(crap) || crap >= limit;
}

export function evaluateCrapEntries(
  entries: readonly CrapFunctionEntry[],
  limit: number = STRICT_CRAP_LIMIT,
): CrapEvaluation {
  const offenders = entries.filter((entry) =>
    exceedsCrapLimit(entry.crap, limit),
  );
  const missingCoverage = entries.filter((entry) =>
    isCoverageMissing(entry.coverage),
  );
  const ok =
    entries.length > 0 &&
    offenders.length === 0 &&
    missingCoverage.length === 0;

  return {
    ok,
    offenders,
    missingCoverage,
  };
}
