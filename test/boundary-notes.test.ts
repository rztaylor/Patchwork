// The boundary notes in src/ against the code they describe: every unit has one, its "Depends on" and
// "Used by" lines name what the imports say, and the core note names every core file (PAT-232).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const SRC = new URL("../src/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, SRC), "utf8");
const paths = readdirSync(SRC, { recursive: true, encoding: "utf8" });
const code = paths.filter((p) => /\.(ts|json)$/.test(p));

/** What a path belongs to, as the notes name it: its folder (`ui/`), a file directly in src/ (`dom.ts`), or a package. */
const unitOf = (path: string) => path.replace(/\/.*/, "/");
const units = [...new Set(code.map(unitOf))].sort();

/**
 * The units and packages a file imports from, its own unit left out. Sees every form of import and re-export
 * written on one line, and one over several lines by its last line (`} from "x"`), but not an `import(` whose
 * path is on the next line. Paths are in double quotes, as all of src/ writes them. Lines of comment are skipped.
 */
function importedBy(path: string): string[] {
  const lines = read(path).replace(/^\s*(?:\/\/|\/?\*).*/gm, "");
  const found = lines.matchAll(/^(?:(?:import|export|\}).*\bfrom |import )"(.+?)"|\bimport\("(.+?)"/gm);
  return [...found].map(([, declared, called]) => {
    const from = declared ?? called;
    if (!from.startsWith(".")) return unitOf(from);
    const target = new URL(from, new URL(path, SRC)).href.slice(SRC.href.length);
    return unitOf(target.includes("/") ? target : target.replace(/(\.ts)?$/, ".ts"));
  }).filter((unit) => unit !== unitOf(path));
}
const imports = new Map(units.map((unit) => [unit, new Set(code.filter((p) => unitOf(p) === unit).flatMap(importedBy))]));

const notePath = (unit: string) => (unit.endsWith("/") ? `${unit}BOUNDARY.md` : unit.replace(/\.ts$/, ".boundary.md"));

/** The units named in backticks on the note's line that starts with `label`. */
function named(unit: string, label: string): string[] {
  const line = read(notePath(unit)).split("\n").find((l) => l.startsWith(`- ${label}: `));
  assert.ok(line, `${notePath(unit)} has a "${label}" line`);
  return [...new Set([...line.matchAll(/`(.+?)`/g)].map((m) => unitOf(m[1])))].sort();
}

test("Every unit has a boundary note, short enough to be read first", () => {
  assert.deepEqual(paths.filter((p) => /boundary\.md$/i.test(p)).sort(), units.map(notePath).sort());
  for (const unit of units) assert.ok(Buffer.byteLength(read(notePath(unit))) <= 2048, `${notePath(unit)} is over 2 KiB`);
});

test("Each note's \"Depends on\" line names what the unit imports", () => {
  for (const unit of units) assert.deepEqual(named(unit, "Depends on"), [...imports.get(unit)!].sort(), notePath(unit));
});

test("Each note's \"Used by\" line names the units that import it", () => {
  for (const unit of units) assert.deepEqual(named(unit, "Used by"), units.filter((other) => imports.get(other)!.has(unit)), notePath(unit));
});

test("The core note names every core file, and no other", () => {
  const list = read("core/BOUNDARY.md").split("\nFiles")[1];
  assert.deepEqual([...list.matchAll(/`(.+?)`/g)].map((m) => `core/${m[1]}`).sort(), code.filter((p) => p.startsWith("core/")).sort());
});
