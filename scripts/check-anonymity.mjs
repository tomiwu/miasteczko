#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, readlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";

// Store each term in parts so that this list does not match itself.
const PARTS = [
  ["un", "iej"],
  ["war", "ta"],
  ["kolegi", "at"],
  ["kolegi", "ack"],
  ["ter", "my"],
  ["7-", "year"],
  ["sied", "mio"],
  ["sied", "em lat"],
  ["7 ", "lat"],
  ["seven-", "year"],
  ["age ", "7"],
  ["aged ", "7"],
  ["łęczy", "ck"],
  ["leczy", "ck"],
  ["bogumi", "ł"],
  ["bogumi", "la"],
  ["targ", "owa"],
  ["dąb", "ska"],
  ["dab", "ska"],
  ["ture", "cka"],
  ["51.", "97"],
  ["18.", "79"],
];

const INFLECTED_RIVER = [
  ["war", "ty"],
  ["war", "cie"],
  ["war", "tę"],
  ["war", "tą"],
].map((parts) => parts.join(""));

export const BANNED_TERMS = [
  ...PARTS.map((parts) => parts.join("")),
  ...INFLECTED_RIVER,
];

function escapeRegExp(value) {
  return value.replace(/[.*+?^$|()[\]\\]/g, "\\$&");
}

function termPattern(term) {
  const body = escapeRegExp(term).replace(/[ -]/g, "[\\s_-]+");
  const whole = INFLECTED_RIVER.includes(term);
  const start = whole
    ? "(?<![\\p{L}\\p{N}])"
    : /^\d/.test(term)
      ? "(?<![\\p{N}])"
      : "";
  const end = whole
    ? "(?![\\p{L}\\p{N}])"
    : /^\D/.test(term) && /\d$/.test(term)
      ? "(?![\\p{N}])"
      : "";
  return new RegExp(start + body + end, "giu");
}

const PATTERNS = BANNED_TERMS.map(termPattern);

function decodeUrl(text) {
  return text.replace(/(?:%[0-9a-f]{2})+/gi, (encoded) => {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return encoded;
    }
  });
}

/** @param {string} text @param {string} file */
export function findInText(text, file) {
  const normalized = decodeUrl(text).normalize("NFC");
  return PATTERNS.flatMap((pattern, index) =>
    [...normalized.matchAll(pattern)].map((match) => ({
      file,
      line: normalized.slice(0, match.index).split("\n").length,
      term: index + 1,
    })),
  ).sort((a, b) => a.line - b.line || a.term - b.term);
}

function pngMetadata(data) {
  const result = [];
  let offset = 8;
  while (offset + 12 <= data.length) {
    const size = data.readUInt32BE(offset);
    const type = data.toString("latin1", offset + 4, offset + 8);
    const content = data.subarray(offset + 8, offset + 8 + size);
    if (type === "zTXt" || type === "iTXt") {
      result.push(content.toString("utf8"));
      result.push(inflateMetadata(type, content));
    } else if (type !== "IDAT") {
      result.push(content.toString("utf8"));
    }
    offset += size + 12;
  }
  return result.join("\n");
}

function inflateMetadata(type, content) {
  const separator = content.indexOf(0);
  if (separator < 0) return "";
  let start = separator + 2;
  if (type === "iTXt") {
    if (content[separator + 1] !== 1) return "";
    const languageEnd = content.indexOf(0, separator + 3);
    const titleEnd = content.indexOf(0, languageEnd + 1);
    start = titleEnd + 1;
  }
  try {
    return inflateSync(content.subarray(start)).toString("utf8");
  } catch {
    return "";
  }
}

/** @param {Buffer} data */
export function contentText(data) {
  if (data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") {
    return pngMetadata(data);
  }
  if (data.subarray(0, 8000).includes(0)) return data.toString("latin1");
  return data.toString("utf8");
}

/** @param {string} root */
export function checkRepository(root) {
  const files = execFileSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
  return files.flatMap((file) => {
    const path = join(root, file);
    const nameHits = findInText(file, file).map((hit) => ({ ...hit, line: 0 }));
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat || stat.isDirectory()) return nameHits;
    const data = stat.isSymbolicLink()
      ? Buffer.from(readlinkSync(path))
      : readFileSync(path);
    return [...nameHits, ...findInText(contentText(data), file)];
  });
}

/** @param {{file: string, line: number}[]} hits */
export function formatReport(hits) {
  if (hits.length === 0) return "Anonymity check passed: 0 matches.";
  const lines = hits.map((hit) =>
    hit.line === 0
      ? hit.file + ": file name contains a banned term."
      : hit.file + ":" + hit.line + ": banned term.",
  );
  return [
    ...lines,
    "Anonymity check failed: " + hits.length + " matches.",
    "Use generic words for the town, its places and the players.",
  ].join("\n");
}

function main() {
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
    encoding: "utf8",
  }).trim();
  const hits = checkRepository(root);
  const report = formatReport(hits);
  if (hits.length > 0) {
    console.error(report);
    process.exitCode = 1;
  } else {
    console.log(report);
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
