import test from "node:test";
import assert from "node:assert/strict";
import { blockAt, cursorBesideBlock, describeBlock, lineBelow, readBlockLines, shownPictures } from "../src/core/block.ts";
import { readNote } from "./read-note.ts";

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
  assert.deepEqual(readBlockLines(readNote(doc), 2), expected);
  assert.deepEqual(readBlockLines(readNote(doc), 4), expected);
  assert.deepEqual(readBlockLines(readNote(doc), 5), expected);
});

test("auto template id is null", () => {
  assert.equal(readBlockLines(readNote(doc), 14)?.templateId, null);
  assert.equal(readBlockLines(readNote(doc), 14)?.kind, "collage");
});

test("gallery: any line in the run", () => {
  assert.deepEqual(readBlockLines(readNote(doc), 7), { kind: "gallery", startLine: 7, endLine: 8, templateId: null });
  assert.deepEqual(readBlockLines(readNote(doc), 8), { kind: "gallery", startLine: 7, endLine: 8, templateId: null });
});

test("not a block: other callouts, lone images, text, out of range", () => {
  assert.equal(readBlockLines(readNote(doc), 10), null);
  assert.equal(readBlockLines(readNote(doc), 11), null);
  assert.equal(readBlockLines(readNote(doc), 13), null);
  assert.equal(readBlockLines(readNote(doc), 0), null);
  assert.equal(readBlockLines(readNote(doc), 99), null);
  assert.equal(readBlockLines(readNote(doc), -1), null);
});

test("a collage on the note's first line is found from its header", () => {
  assert.deepEqual(readBlockLines(readNote(["> [!collage]", "> ![[a.jpg]]"]), 0), { kind: "collage", startLine: 0, endLine: 1, templateId: null });
});

test("two pictures on one line are a gallery only with same-line galleries on", () => {
  assert.equal(readBlockLines(readNote(["![[a.jpg]] ![[b.jpg]]"]), 0), null);
  assert.deepEqual(readBlockLines(readNote(["![[a.jpg]] ![[b.jpg]]"]), 0, true), { kind: "gallery", startLine: 0, endLine: 0, templateId: null });
});

test("blockAt gives a collage's text, pictures, template and header settings", () => {
  const lines = ["Intro", "", "> [!collage-2a|pw:gap=12]", "> ![[a.jpg|pw:caption=A]]", "> ![[b.jpg]]", "", "After"];
  const b = blockAt(readNote(lines), 3);
  assert.equal(b?.kind, "collage");
  assert.equal(b?.text, lines.slice(2, 5).join("\n"));
  assert.equal(b?.templateId, "2a");
  assert.deepEqual(b?.overrides, { gap: 12 });
  assert.deepEqual(b?.spans.map((s) => s.embed.target), ["a.jpg", "b.jpg"]);
  assert.deepEqual([b?.startLine, b?.endLine], [2, 4]);
  assert.equal(blockAt(readNote(lines), 0), null);
});

test("blockAt gives a gallery no template or settings, and honours same-line galleries", () => {
  const b = blockAt(readNote(["![[a.jpg]]", "![[b.jpg]]"]), 1);
  assert.deepEqual({ ...b, spans: b?.spans.length }, { kind: "gallery", text: "![[a.jpg]]\n![[b.jpg]]", templateId: null, overrides: {}, spans: 2, startLine: 0, endLine: 1 });
  assert.equal(blockAt(readNote(["![[a.jpg]] ![[b.jpg]]"]), 0), null);
  assert.equal(blockAt(readNote(["![[a.jpg]] ![[b.jpg]]"]), 0, true)?.spans.length, 2);
});

test("describeBlock reads a draft the same way, including an empty one", () => {
  assert.deepEqual(describeBlock("gallery", ""), { kind: "gallery", text: "", templateId: null, spans: [], overrides: {} });
  const collage = "> [!collage|pw:radius=4]\n> ![[a.jpg]]";
  const d = describeBlock("collage", collage);
  assert.equal(d.templateId, null);
  assert.deepEqual(d.overrides, { radius: 4 });
  assert.deepEqual(blockAt(readNote(collage), 0), { ...d, startLine: 0, endLine: 1 });
});

test("a collage shown in code or written in the frontmatter is not a block (PAT-158)", () => {
  const fenced = ["Text", "", "```md", "> [!collage]", "> ![[a.jpg]]", "> ![[b.jpg]]", "```"];
  for (const line of [3, 4, 5]) assert.equal(readBlockLines(readNote(fenced), line), null);
  assert.equal(blockAt(readNote(fenced), 4), null);
  const tilde = ["~~~~", "> [!collage-3b]", "> ![[a.jpg]]", "~~~", "> ![[b.jpg]]", "~~~~"];
  for (const line of [1, 2, 4]) assert.equal(readBlockLines(readNote(tilde), line), null);
  const indented = ["Text", "", "    > [!collage]", "    > ![[a.jpg]]", "    > ![[b.jpg]]"];
  for (const line of [2, 3, 4]) assert.equal(readBlockLines(readNote(indented), line), null);
  const tab = ["", "\t> [!collage]", "\t> ![[a.jpg]]"];
  assert.equal(readBlockLines(readNote(tab), 2), null);
  const props = ["---", "quote: >", "> [!collage]", "> ![[a.jpg]]", "---", "Body"];
  for (const line of [2, 3]) assert.equal(readBlockLines(readNote(props), line), null);
  // A first line of `---` never closed: the editor shows the whole note as properties.
  assert.equal(readBlockLines(readNote(["---", "> [!collage]", "> ![[a.jpg]]"]), 2), null);
});

test("a real collage next to code is still found (PAT-158)", () => {
  const lines = ["```", "> [!collage]", "```", "> [!collage-2a]", "> ![[a.jpg]]", "> ![[b.jpg]]"];
  assert.deepEqual(readBlockLines(readNote(lines), 4), { kind: "collage", startLine: 3, endLine: 5, templateId: "2a" });
  // In a list item, four-column indentation is the item's content, not code.
  const list = ["- Pictures", "", "    > [!collage]", "    > ![[a.jpg]]"];
  assert.equal(readBlockLines(readNote(list), 3)?.kind, "collage");
  // Indented text continuing a paragraph is not code either.
  const para = ["Text", "    > [!collage]", "    > ![[a.jpg]]"];
  assert.equal(readBlockLines(readNote(para), 2)?.kind, "collage");
});

test("pictures in indented code, the properties or under a list item are not a gallery block (PAT-222)", () => {
  const indented = ["Text", "", "    ![[a.jpg]]", "    ![[b.jpg]]"];
  for (const line of [2, 3]) assert.equal(readBlockLines(readNote(indented), line), null);
  assert.equal(blockAt(readNote(indented), 2), null);
  const tab = ["", "\t![[a.jpg]]", "\t![[b.jpg]]"];
  assert.equal(readBlockLines(readNote(tab), 1), null);
  assert.equal(readBlockLines(readNote(["---", "![[a.jpg]]", "![[b.jpg]]"]), 1), null);
  const list = ["- Pictures", "  ![[a.jpg]]", "  ![[b.jpg]]", "", "    ![[c.jpg]]", "    ![[d.jpg]]"];
  for (const line of [1, 2, 4, 5]) assert.equal(readBlockLines(readNote(list), line), null);
});

test("a real gallery next to indented code is still found (PAT-222)", () => {
  const lines = ["    ![[x.jpg]]", "    ![[y.jpg]]", "", "![[a.jpg]]", "![[b.jpg]]"];
  assert.deepEqual(readBlockLines(readNote(lines), 4), { kind: "gallery", startLine: 3, endLine: 4, templateId: null });
  // Indented lines continuing a paragraph are not code.
  assert.equal(readBlockLines(readNote(["  ![[a.jpg]]", "    ![[b.jpg]]"]), 1)?.kind, "gallery");
});

test("cursorBesideBlock: outside the block, on the side nearer the picture (PAT-191)", () => {
  const lines = ["Intro text", "", "![[a.jpg]]", "![[b.jpg]]", "", "After"];
  // Top half: the end of the nearest line with text above. Bottom half: the start of the one below.
  assert.deepEqual(cursorBesideBlock(readNote(lines), 2, 3, true), { line: 0, ch: 10 });
  assert.deepEqual(cursorBesideBlock(readNote(lines), 2, 3, false), { line: 5, ch: 0 });
  const tight = ["Intro", "![[a.jpg]]", "![[b.jpg]]", "Outro"];
  assert.deepEqual(cursorBesideBlock(readNote(tight), 1, 2, true), { line: 0, ch: 5 });
  assert.deepEqual(cursorBesideBlock(readNote(tight), 1, 2, false), { line: 3, ch: 0 });
});

test("cursorBesideBlock: never on a blank line next to the block, where typing would join it", () => {
  const lines = ["## Heading", "", "  ", "![[a.jpg]]", "![[b.jpg]]", "", " ", "Text"];
  assert.deepEqual(cursorBesideBlock(readNote(lines), 3, 4, true), { line: 0, ch: 10 });
  assert.deepEqual(cursorBesideBlock(readNote(lines), 3, 4, false), { line: 7, ch: 0 });
});

test("cursorBesideBlock: a missing side falls back to the other; none gives null", () => {
  const first = ["![[a.jpg]]", "![[b.jpg]]", "", "After"];
  assert.deepEqual(cursorBesideBlock(readNote(first), 0, 1, true), { line: 3, ch: 0 });
  const last = ["Before", "", "![[a.jpg]]", "![[b.jpg]]", ""];
  assert.deepEqual(cursorBesideBlock(readNote(last), 2, 3, false), { line: 0, ch: 6 });
  assert.equal(cursorBesideBlock(readNote(["", "![[a.jpg]]", "![[b.jpg]]", ""]), 1, 2, true), null);
});

test("cursorBesideBlock: never into frontmatter or another block", () => {
  const fm = ["---", "tags: x", "---", "", "![[a.jpg]]", "![[b.jpg]]", "Text"];
  assert.deepEqual(cursorBesideBlock(readNote(fm), 4, 5, true), { line: 6, ch: 0 }, "the closing --- is properties");
  const collageAbove = ["> [!collage-2h]", "> ![[a.jpg]]", "> ![[b.jpg]]", "", "![[c.jpg]]", "![[d.jpg]]", "Text"];
  assert.deepEqual(cursorBesideBlock(readNote(collageAbove), 4, 5, true), { line: 6, ch: 0 });
  const between = ["> [!collage-2h]", "> ![[a.jpg]]", "> ![[b.jpg]]", "", "![[c.jpg]]", "![[d.jpg]]", "", "> [!collage-2h]", "> ![[e.jpg]]", "> ![[f.jpg]]"];
  assert.equal(cursorBesideBlock(readNote(between), 4, 5, false), null);
});

test("cursorBesideBlock: a line of pictures side by side is a block only with same-line galleries on", () => {
  const lines = ["Intro", "> [!collage-2h]", "> ![[a.jpg]]", "> ![[b.jpg]]", "![[c.jpg]] ![[d.jpg]]"];
  // Off (the default): the last line is not a gallery, so the cursor can go there.
  assert.deepEqual(cursorBesideBlock(readNote(lines), 1, 3, false), { line: 4, ch: 0 });
  // On: that line is a gallery, so the cursor goes above the collage instead.
  assert.deepEqual(cursorBesideBlock(readNote(lines), 1, 3, false, true), { line: 0, ch: 5 });
});

test("shownPictures: every picture of a block but those in a collage's title, which is hidden (PAT-257)", () => {
  const shown = (kind: "collage" | "gallery", text: string) => shownPictures(kind, text).map((s) => text.slice(s.from, s.to));
  assert.deepEqual(shown("collage", "> [!collage] ![[t.jpg]]\n> ![[a.jpg]]\n> ![[b.jpg]]"), ["![[a.jpg]]", "![[b.jpg]]"]);
  // The title of a second collage joined below the first is drawn as part of the first.
  assert.deepEqual(shown("collage", "> [!collage] ![[t.jpg]]\n> ![[a.jpg]]\n> [!collage] ![[u.jpg]]\n> ![[b.jpg]]"), ["![[a.jpg]]", "![[u.jpg]]", "![[b.jpg]]"]);
  assert.deepEqual(shown("collage", "> [!collage] ![[t.jpg]]"), []);
  // Those past the ninth count.
  const eleven = Array.from({ length: 11 }, (_, i) => `![[p${i}.jpg]]`);
  assert.deepEqual(shown("collage", ["> [!collage] ![[t.jpg]]", ...eleven.map((e) => `> ${e}`)].join("\n")), eleven);
  assert.deepEqual(shown("gallery", "![[a.jpg]] ![[b.jpg]]\n![[c.jpg]]"), ["![[a.jpg]]", "![[b.jpg]]", "![[c.jpg]]"]);
});

test("lineBelow makes a line to write on after a block that ends the note, with a blank line between", () => {
  const block = ["![[d.jpg]]", "![[e.jpg]]"];
  for (const after of ["", "\n"]) {
    const added = lineBelow(after);
    const lines = (block.join("\n") + after + added + "More words").split("\n");
    assert.deepEqual(lines, [...block, "", "More words"]);
    assert.equal(readBlockLines(readNote(lines), 0)?.kind, "gallery");
  }
  for (const after of ["\n\n", "\nText", "\n\nText"]) assert.equal(lineBelow(after), null);
});

test("collageList has every collage once, in order, and none in code", () => {
  const list = readNote([...doc, "", "```", "> [!collage]", "> ![[g.jpg]]", "```"]).collageList;
  assert.deepEqual(list.map((c) => [c.start, c.end]), [[2, 5], [14, 15]]);
});
