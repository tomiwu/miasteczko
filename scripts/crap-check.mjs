#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const COVERAGE_FILE = resolve(
  process.env.CRAP_COVERAGE_FILE ?? "coverage/coverage-final.json",
);
const STRICT_LIMIT = Number(process.env.CRAP_STRICT_LIMIT ?? "6");

if (!existsSync(COVERAGE_FILE)) {
  console.error(
    `CRAP check failed: coverage file not found at ${COVERAGE_FILE}`,
  );
  process.exit(1);
}

const rawCoverage = JSON.parse(readFileSync(COVERAGE_FILE, "utf8"));
if (
  !rawCoverage ||
  typeof rawCoverage !== "object" ||
  Object.keys(rawCoverage).length === 0
) {
  console.error(`CRAP check failed: coverage file is empty: ${COVERAGE_FILE}`);
  process.exit(1);
}

const bin = resolve("node_modules/.bin/crap-ts");
const args = [
  "score",
  "--json",
  "--skip-coverage",
  "--report-only",
  "--all",
  "--min-lines",
  "1",
  "--coverage-file",
  COVERAGE_FILE,
  "--include",
  "src/**",
  "--exclude",
  "src/main.ts",
];

const stdout = execFileSync(bin, args, {
  encoding: "utf8",
  maxBuffer: 10 * 1024 * 1024,
});
const report = JSON.parse(stdout);
const rows = Array.isArray(report.functions)
  ? report.functions
  : Array.isArray(report.rows)
    ? report.rows
    : Array.isArray(report.results)
      ? report.results
      : [];

if (rows.length === 0) {
  console.error("CRAP check failed: crap-ts returned zero analyzed functions.");
  process.exit(1);
}

const offenders = [];
const missingCoverage = [];

for (const row of rows) {
  const score = Number(row.crap ?? row.crapScore ?? row.score);
  const cov = row.coverage ?? row.coveragePercent ?? row.lineCoverage;
  const label = `${row.file ?? row.path ?? "?"}:${row.name ?? row.functionName ?? "?"}`;
  if (cov === null || cov === undefined || Number.isNaN(Number(cov))) {
    missingCoverage.push(label);
  }
  if (!Number.isFinite(score) || score >= STRICT_LIMIT) {
    offenders.push({ label, score, cov });
  }
}

console.log(
  `CRAP check analyzed ${rows.length} functions (strict limit: < ${STRICT_LIMIT}).`,
);

if (missingCoverage.length > 0) {
  console.error(
    `CRAP check failed: missing coverage for: ${missingCoverage.join(", ")}`,
  );
  process.exit(1);
}

if (offenders.length > 0) {
  for (const item of offenders) {
    console.error(`FAIL ${item.label} crap=${item.score} coverage=${item.cov}`);
  }
  process.exit(1);
}

console.log("CRAP check passed.");
