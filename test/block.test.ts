import test from "node:test";
import assert from "node:assert/strict";
import { readBlockLines } from "../src/core/block.ts";

const doc = [
  "# Title",            // 0
  "",                   // 1
  "> [!collage-3b]",    // 2
  "> ![[a.jpg]]",       // 3
  "> ![[b.jpg]]",       // 4
  "> ![[c.jpg]]",       // 5
  "",                   // 6
  "![[d.jpg]]",         // 7
  "![[e.jpg]]",         // 8
  "",                   // 9
  "> [!note] Hello",    // 10
  "> text",             // 11
  "",                   // 12
  "![[lone.jpg]]",      // 13
  "> [!collage]",       // 14
  "> ![[f.jpg]]",       // 15
];

test("collage: header line or any line inside the quote block", () => {
  const expected = { kind: "collage", startLine: 2, endLine: 5, templateId: "3b" };
  assert.deepEqual(readBlockLines(doc, 2), expected);
  assert.deepEqual(readBlockLines(doc, 4), expected);
  assert.deepEqual(readBlockLines(doc, 5), expected);
});

test("auto template id is null", () => {
  assert.equal(readBlockLines(doc, 14)?.templateId, null);
  assert.equal(readBlockLines(doc, 14)?.kind, "collage");
});

test("gallery: any line in the run", () => {
  assert.deepEqual(readBlockLines(doc, 7), { kind: "gallery", startLine: 7, endLine: 8, templateId: null });
  assert.deepEqual(readBlockLines(doc, 8), { kind: "gallery", startLine: 7, endLine: 8, templateId: null });
});

test("not a block: other callouts, lone images, text, out of range", () => {
  assert.equal(readBlockLines(doc, 10), null);
  assert.equal(readBlockLines(doc, 11), null);
  assert.equal(readBlockLines(doc, 13), null);
  assert.equal(readBlockLines(doc, 0), null);
  assert.equal(readBlockLines(doc, 99), null);
  assert.equal(readBlockLines(doc, -1), null);
});

test("a collage on the note's first line is found from its header", () => {
  assert.deepEqual(readBlockLines(["> [!collage]", "> ![[a.jpg]]"], 0), { kind: "collage", startLine: 0, endLine: 1, templateId: null });
});

test("two pictures on one line are a gallery only with same-line galleries on", () => {
  assert.equal(readBlockLines(["![[a.jpg]] ![[b.jpg]]"], 0), null);
  assert.deepEqual(readBlockLines(["![[a.jpg]] ![[b.jpg]]"], 0, true), { kind: "gallery", startLine: 0, endLine: 0, templateId: null });
});
