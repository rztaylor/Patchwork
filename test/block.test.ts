import test from "node:test";
import assert from "node:assert/strict";
import { blockAt, describeBlock, readBlockLines } from "../src/core/block.ts";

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

test("blockAt gives a collage's text, pictures, template and header settings", () => {
  const lines = ["Intro", "", "> [!collage-2a|pw:gap=12]", "> ![[a.jpg|pw:caption=A]]", "> ![[b.jpg]]", "", "After"];
  const b = blockAt(lines, 3);
  assert.equal(b?.kind, "collage");
  assert.equal(b?.text, lines.slice(2, 5).join("\n"));
  assert.equal(b?.templateId, "2a");
  assert.deepEqual(b?.overrides, { gap: 12 });
  assert.deepEqual(b?.spans.map((s) => s.embed.target), ["a.jpg", "b.jpg"]);
  assert.deepEqual([b?.startLine, b?.endLine], [2, 4]);
  assert.equal(blockAt(lines, 0), null);
});

test("blockAt gives a gallery no template or settings, and honours same-line galleries", () => {
  const b = blockAt(["![[a.jpg]]", "![[b.jpg]]"], 1);
  assert.deepEqual({ ...b, spans: b?.spans.length }, { kind: "gallery", text: "![[a.jpg]]\n![[b.jpg]]", templateId: null, overrides: {}, spans: 2, startLine: 0, endLine: 1 });
  assert.equal(blockAt(["![[a.jpg]] ![[b.jpg]]"], 0), null);
  assert.equal(blockAt(["![[a.jpg]] ![[b.jpg]]"], 0, true)?.spans.length, 2);
});

test("describeBlock reads a draft the same way, including an empty one", () => {
  assert.deepEqual(describeBlock("gallery", ""), { kind: "gallery", text: "", templateId: null, spans: [], overrides: {} });
  const collage = "> [!collage|pw:radius=4]\n> ![[a.jpg]]";
  const d = describeBlock("collage", collage);
  assert.equal(d.templateId, null);
  assert.deepEqual(d.overrides, { radius: 4 });
  assert.deepEqual(blockAt(collage.split("\n"), 0), { ...d, startLine: 0, endLine: 1 });
});

test("a collage shown in code or written in the frontmatter is not a block (PAT-158)", () => {
  const fenced = ["Text", "", "```md", "> [!collage]", "> ![[a.jpg]]", "> ![[b.jpg]]", "```"];
  for (const line of [3, 4, 5]) assert.equal(readBlockLines(fenced, line), null);
  assert.equal(blockAt(fenced, 4), null);
  const tilde = ["~~~~", "> [!collage-3b]", "> ![[a.jpg]]", "~~~", "> ![[b.jpg]]", "~~~~"];
  for (const line of [1, 2, 4]) assert.equal(readBlockLines(tilde, line), null);
  const indented = ["Text", "", "    > [!collage]", "    > ![[a.jpg]]", "    > ![[b.jpg]]"];
  for (const line of [2, 3, 4]) assert.equal(readBlockLines(indented, line), null);
  const tab = ["", "\t> [!collage]", "\t> ![[a.jpg]]"];
  assert.equal(readBlockLines(tab, 2), null);
  const props = ["---", "quote: >", "> [!collage]", "> ![[a.jpg]]", "---", "Body"];
  for (const line of [2, 3]) assert.equal(readBlockLines(props, line), null);
  // A first line of `---` never closed: the editor shows the whole note as properties.
  assert.equal(readBlockLines(["---", "> [!collage]", "> ![[a.jpg]]"], 2), null);
});

test("a real collage next to code is still found (PAT-158)", () => {
  const lines = ["```", "> [!collage]", "```", "> [!collage-2a]", "> ![[a.jpg]]", "> ![[b.jpg]]"];
  assert.deepEqual(readBlockLines(lines, 4), { kind: "collage", startLine: 3, endLine: 5, templateId: "2a" });
  // In a list item, four-column indentation is the item's content, not code.
  const list = ["- Pictures", "", "    > [!collage]", "    > ![[a.jpg]]"];
  assert.equal(readBlockLines(list, 3)?.kind, "collage");
  // Indented text continuing a paragraph is not code either.
  const para = ["Text", "    > [!collage]", "    > ![[a.jpg]]"];
  assert.equal(readBlockLines(para, 2)?.kind, "collage");
});
