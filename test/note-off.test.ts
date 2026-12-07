import test from "node:test";
import assert from "node:assert/strict";
import { isDisabledByFrontmatter, isOffProperties, isOffValue, propertiesFromLines } from "../src/core/noteSettings.ts";

// Each value as Obsidian's parser hands it over (false is a boolean; no and off stay text), and as
// written in the note's text, which Live Preview reads. Both must give the same answer.
const CASES: { written: string; parsed: unknown; off: boolean }[] = [
  { written: "false", parsed: false, off: true },
  { written: "False", parsed: false, off: true },
  { written: "no", parsed: "no", off: true },
  { written: "No", parsed: "No", off: true },
  { written: "off", parsed: "off", off: true },
  { written: "OFF", parsed: "OFF", off: true },
  { written: '"false"', parsed: "false", off: true },
  { written: "'no'", parsed: "no", off: true },
  { written: "true", parsed: true, off: false },
  { written: "yes", parsed: "yes", off: false },
  { written: "on", parsed: "on", off: false },
  { written: "0", parsed: 0, off: false },
  { written: "", parsed: null, off: false },
  { written: "nope", parsed: "nope", off: false },
];

test("each value of patchwork turns the note off, or leaves it on, the same way parsed and written", () => {
  for (const c of CASES) {
    assert.equal(isOffValue(c.parsed), c.off, `parsed ${JSON.stringify(c.parsed)}`);
    assert.equal(isOffProperties({ patchwork: c.parsed }), c.off, `properties ${c.written}`);
    assert.equal(isDisabledByFrontmatter(["---", `patchwork: ${c.written}`, "---", "text"]), c.off, `lines ${c.written}`);
  }
});

test("a missing property, or no properties, leaves the note on", () => {
  assert.equal(isOffValue(undefined), false);
  assert.equal(isOffValue(" off "), true, "spaces around the word");
  assert.equal(isOffValue(" "), false);
  assert.equal(isOffProperties(undefined), false);
  assert.equal(isOffProperties(null), false);
  assert.equal(isOffProperties({ title: "x" }), false);
  assert.equal(isDisabledByFrontmatter(["---", "title: x", "---"]), false);
  assert.equal(isDisabledByFrontmatter([]), false);
});

test("the property name may be in any case, in properties and in text", () => {
  assert.equal(isOffProperties({ Patchwork: false }), true);
  assert.equal(isOffProperties({ PATCHWORK: "off" }), true);
  assert.equal(isDisabledByFrontmatter(["---", "title: x", "Patchwork:  False ", "---"]), true);
  // A longer name is another property.
  assert.equal(isOffProperties({ "patchwork-gap": false }), false);
  assert.equal(isDisabledByFrontmatter(["---", "patchwork-gap: no", "---"]), false);
});

test("only the frontmatter counts", () => {
  assert.equal(isDisabledByFrontmatter(["---", "title: x", "---", "patchwork: false"]), false);
  assert.equal(isDisabledByFrontmatter(["patchwork: false"]), false);
  assert.equal(isDisabledByFrontmatter(["---", "patchwork: false"]), false); // never closed
});

test("properties are read from text with quotes removed and comments dropped", () => {
  assert.deepEqual(propertiesFromLines(["---", "a: 1", 'b: "two"', "c: x # note", "  - list item", "---"]), { a: "1", b: "two", c: "x" });
  assert.deepEqual(propertiesFromLines(["text"]), {});
});
