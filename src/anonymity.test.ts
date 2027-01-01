import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BANNED_TERMS,
  checkRepository,
  contentText,
  findInText,
  formatReport,
} from "../scripts/check-anonymity.mjs";

const script = resolve("scripts/check-anonymity.mjs");
const term = (index: number): string => BANNED_TERMS[index] ?? "";

function pngChunk(type: string, content: Buffer): Buffer {
  const size = Buffer.alloc(4);
  size.writeUInt32BE(content.length);
  return Buffer.concat([size, Buffer.from(type), content, Buffer.alloc(4)]);
}

function png(...chunks: Buffer[]): Buffer {
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), ...chunks]);
}

describe("anonymity text check", () => {
  it("detects every banned term in upper and lower case", () => {
    for (const banned of BANNED_TERMS) {
      expect(findInText(banned, "a.md")).toHaveLength(1);
      expect(findInText(banned.toUpperCase(), "a.md").length).toBeGreaterThan(
        0,
      );
    }
  });

  it("detects encoded terms, inflected names and terms across lines", () => {
    const coordinates = BANNED_TERMS.filter((value) => value.includes("."));
    for (const coordinate of coordinates) {
      expect(findInText(coordinate + "123", "a.md")).toHaveLength(1);
    }
    const town = term(0) + "ów";
    expect(findInText(encodeURIComponent(town), "a.md")).toHaveLength(1);
    expect(findInText(term(0) + "owie", "a.md")).toHaveLength(1);
    expect(
      findInText(
        "first line\nsecond line: " + term(5).replace("-", "\n"),
        "a.md",
      ),
    ).toEqual([{ file: "a.md", line: 2, term: 6 }]);
  });

  it("allows generic text and unrelated numbers", () => {
    expect(
      findInText(
        "The castle and the thermal park are across the river from the old town.\n" +
          "This game is for children. Require all seven jobs.\n" +
          "17 years, 27 lat, 100% and %FF and %E0%A4%A",
        "a.md",
      ),
    ).toEqual([]);
  });

  it("reads text and image metadata", () => {
    const hidden = Buffer.from(term(0));
    expect(findInText(contentText(Buffer.from("clean")), "a")).toEqual([]);
    const plain = png(
      pngChunk("tEXt", Buffer.concat([Buffer.from("Title\0"), hidden])),
    );
    const compressed = png(
      pngChunk(
        "zTXt",
        Buffer.concat([Buffer.from("Title\0\0"), deflateSync(hidden)]),
      ),
    );
    const international = png(
      pngChunk(
        "iTXt",
        Buffer.concat([Buffer.from("Title\0\x01\0\0\0"), deflateSync(hidden)]),
      ),
    );
    for (const data of [plain, compressed, international]) {
      expect(findInText(contentText(data), "a.png")).toHaveLength(1);
    }
    expect(
      findInText(
        contentText(png(pngChunk("IDAT", Buffer.from([0, 1, 2])))),
        "a.png",
      ),
    ).toEqual([]);
    expect(
      findInText(
        contentText(Buffer.concat([Buffer.from([0]), hidden])),
        "a.bin",
      ),
    ).toHaveLength(1);
    expect(
      contentText(
        png(
          pngChunk("zTXt", Buffer.from("none")),
          pngChunk("zTXt", Buffer.from("Title\0\0bad")),
          pngChunk("iTXt", Buffer.from("Title\0\0\0\0\0clean")),
        ),
      ),
    ).toContain("clean");
  });

  it("reports the file and line or the file name", () => {
    expect(formatReport([])).toBe("Anonymity check passed: 0 matches.");
    const report = formatReport([
      { file: "a.md", line: 3, term: 1 },
      { file: "b.md", line: 0, term: 1 },
    ]);
    expect(report).toContain("a.md:3:");
    expect(report).toContain("b.md: file name");
    expect(report).toContain("2 matches");
  });
});

describe("anonymity repository check", () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "anonymity-"));
    execFileSync("git", ["init", "-q"], { cwd: root });
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function track(name: string, content: string) {
    writeFileSync(join(root, name), content);
    execFileSync("git", ["add", "--", name], { cwd: root });
  }

  function run() {
    return spawnSync(process.execPath, [script], {
      cwd: root,
      encoding: "utf8",
    });
  }

  it("fails before the fix and passes after the fix", () => {
    track("notes.md", "clean\n" + term(1));
    writeFileSync(join(root, "untracked.md"), term(0));
    const before = run();
    expect(before.status).toBe(1);
    expect(before.stderr).toContain("notes.md:2:");
    expect(before.stderr).not.toContain("untracked.md");

    writeFileSync(join(root, "notes.md"), "clean\nthe river");
    const after = run();
    expect(after.status).toBe(0);
    expect(after.stdout).toContain("0 matches");
  });

  it("checks file names and symbolic links and ignores deleted files", () => {
    const name = term(0) + ".md";
    track(name, "clean");
    symlinkSync(term(1), join(root, "link"));
    execFileSync("git", ["add", "link"], { cwd: root });
    track("deleted.md", term(0));
    unlinkSync(join(root, "deleted.md"));
    expect(existsSync(join(root, "deleted.md"))).toBe(false);
    expect(checkRepository(root)).toEqual([
      { file: "link", line: 1, term: 2 },
      { file: name, line: 0, term: 1 },
    ]);
  });

  it("passes for all tracked files in this repository", () => {
    expect(checkRepository(resolve("."))).toEqual([]);
  });
});
