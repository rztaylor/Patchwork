// Edits on the notes most likely to be damaged: malformed embeds, headers with a title and fold
// marker edited again and again, and splits undone by joins (PAT-173). Code and frontmatter cases are
// in block.test.ts and regroup.test.ts (PAT-158).
import test from "node:test";
import assert from "node:assert/strict";
import { embedForCollage, replaceKeepingLayout, setEmbedAlign, setEmbedCaption, setEmbedFloat, setEmbedFloatWidth, setEmbedParam } from "../src/core/embedEdit.ts";
import { setTemplateId, withChoice, withOverride, withTemplateId } from "../src/core/layoutEdit.ts";
import { applyPictureAction } from "../src/core/regroup.ts";
import { readNote } from "./read-note.ts";

const SETTERS: [string, (e: string) => string][] = [
  ["setEmbedParam", (e) => setEmbedParam(e, "solo", "")],
  ["setEmbedParam remove", (e) => setEmbedParam(e, "focus", null)],
  ["setEmbedFloat", (e) => setEmbedFloat(e, "left", 40)],
  ["setEmbedFloat off", (e) => setEmbedFloat(e, null, 40)],
  ["setEmbedFloatWidth", (e) => setEmbedFloatWidth(e, 33)],
  ["setEmbedAlign", (e) => setEmbedAlign(e, "center", 40)],
  ["setEmbedCaption", (e) => setEmbedCaption(e, "Hi")],
  ["embedForCollage", (e) => embedForCollage(e)],
];

test("malformed embeds are left exactly as written by every setter", () => {
  for (const bad of ["![[a.jpg", "![[a.jpg|cap]", "![a]b](x.png)", "![[a|b]c]]", "![[]]", "![]()x", "not an embed", ""]) {
    for (const [name, set] of SETTERS) assert.equal(set(bad), bad, `${name} on ${JSON.stringify(bad)}`);
  }
});

test("a markdown embed keeps its link and title through every setter", () => {
  const embed = '![alt|pw:focus=10,20](<my pic.png> "The title")';
  for (const [name, set] of SETTERS) assert.ok(set(embed).endsWith('](<my pic.png> "The title")'), name);
  assert.equal(setEmbedCaption(embed, "New"), '![New|pw:focus=10,20](<my pic.png> "The title")');
});

test("a wikilink's target, heading and alias-like text are never touched", () => {
  const embed = "![[Folder/My pic.jpg#^block|cap|pw:focus=1,2|300]]";
  for (const [name, set] of SETTERS) assert.ok(set(embed).startsWith("![[Folder/My pic.jpg#^block"), name);
  // Obsidian reads a size only as the last segment: new parameters go before it.
  assert.equal(setEmbedParam(embed, "solo", ""), "![[Folder/My pic.jpg#^block|cap|pw:focus=1,2|pw:solo|300]]");
  assert.equal(replaceKeepingLayout(embed, "![[new.jpg]]"), "![[new.jpg|300]]");
});

test("setting a value and clearing it again leaves the embed byte-identical", () => {
  for (const embed of ["![[a.jpg]]", "![[a.jpg|cap]]", "![[a.jpg|cap|300]]", "![cap](a.png)", "![[a.jpg|PW:Focus=1,2]]"]) {
    assert.equal(setEmbedParam(setEmbedParam(embed, "solo", ""), "solo", null), embed);
    assert.equal(setEmbedFloat(setEmbedFloat(embed, "right", 40), null, 40), embed);
    assert.equal(setEmbedAlign(setEmbedAlign(embed, "center", 40), null, 40), embed);
  }
});

const HEADER = "> [!collage-3b|pw:gap=4]- My *title* | with a bar";

test("repeated header edits keep a titled, folded header byte-identical", () => {
  let text = `${HEADER}\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]`;
  const start = text;
  for (let k = 0; k < 3; k++) {
    text = withOverride(text, "radius", 8);
    text = withChoice(text, "frame", "thick");
    text = withTemplateId(text, "3a");
    text = withTemplateId(text, "3b");
    text = withChoice(text, "frame", null);
    text = withOverride(text, "radius", null);
  }
  assert.equal(text, start);
  // The template id comes and goes without touching the title or fold marker.
  assert.equal(setTemplateId(setTemplateId(HEADER, null), "3b"), HEADER);
  assert.equal(setTemplateId(HEADER, null), "> [!collage|pw:gap=4]- My *title* | with a bar");
});

test("a gallery split and joined again is the note it was", () => {
  const ON = { sameLine: true };
  const note = ["Intro", "", "![[a.jpg]]", "![[b.jpg|cap]]", "![[c.jpg]]", "", "After"];
  const split = applyPictureAction(readNote(note), { line: 3, index: 0 }, "split", ON)!;
  assert.deepEqual(split, ["Intro", "", "![[a.jpg]]", "", "![[b.jpg|cap]]", "![[c.jpg]]", "", "After"]);
  assert.deepEqual(applyPictureAction(readNote(split), { line: 4, index: 0 }, "joinAbove", ON), note);
  // Pictures sharing a line: split, then joined, as a gallery of lines.
  const line = ["![[a.jpg]] ![[b.jpg]]"];
  const parts = applyPictureAction(readNote(line), { line: 0, index: 1 }, "split", ON)!;
  assert.deepEqual(parts, ["![[a.jpg]]", "", "![[b.jpg]]"]);
  assert.deepEqual(applyPictureAction(readNote(parts), { line: 2, index: 0 }, "joinAbove", ON), ["![[a.jpg]]", "![[b.jpg]]"]);
});

test("a collage split keeps its title, fold marker and own settings on the first part only", () => {
  const ON = { sameLine: true };
  const note = [HEADER, "> ![[a.jpg]]", "> ![[b.jpg]]", "> ![[c.jpg]]", "Next"];
  assert.deepEqual(applyPictureAction(readNote(note), { line: 2, index: 0 }, "split", ON), [
    "> [!collage|pw:gap=4]- My *title* | with a bar", "> ![[a.jpg]]", "",
    "> [!collage|pw:gap=4]", "> ![[b.jpg]]", "> ![[c.jpg]]", "", "Next",
  ]);
});
