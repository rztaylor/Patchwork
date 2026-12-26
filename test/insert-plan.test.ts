import test from "node:test";
import assert from "node:assert/strict";
import { draftSelectionRange, planDraftInsert, rangeText } from "../src/core/insertPlan.ts";
import { findEmbedSpans, findImageRuns } from "../src/core/params.ts";
import { selectedEmbeds, type Position } from "../src/core/selection.ts";

/** A note with « » around the selection, or ^ at a bare cursor. */
function parse(marked: string): { lines: string[]; from: Position; to: Position; selected: boolean } {
  const at = (mark: string, text: string): Position | null => {
    const i = text.indexOf(mark);
    if (i < 0) return null;
    const before = text.slice(0, i).split("\n");
    return { line: before.length - 1, ch: before[before.length - 1].length };
  };
  if (marked.includes("^")) {
    const pos = at("^", marked)!;
    return { lines: marked.replace("^", "").split("\n"), from: pos, to: pos, selected: false };
  }
  const from = at("«", marked)!;
  const to = at("»", marked.replace("«", ""))!;
  return { lines: marked.replace("«", "").replace("»", "").split("\n"), from, to, selected: true };
}

const placedOf = (text: string) => findEmbedSpans(text).map((s) => ({ key: s.embed.target, text: s.text }));

/** What the dialog opened with: the widened selection's text and its images. */
function opened(marked: string) {
  const n = parse(marked);
  const r = draftSelectionRange(n.lines, n.from, n.to, n.selected);
  const original = n.selected ? rangeText(n.lines, r.from, r.to) : "";
  return { original, sources: selectedEmbeds(original).map((e) => ({ key: e.target, text: e.text })) };
}

/** Insert `block` into `now` (marked) for a dialog opened on `then` (marked); the note afterwards. */
function insert(now: string, block: string, then = now): string {
  const n = parse(now);
  const plan = planDraftInsert({ ...n, ...opened(then), block, placed: placedOf(block) });
  const text = n.lines.join("\n");
  const offset = (p: Position) => n.lines.slice(0, p.line).reduce((s, l) => s + l.length + 1, 0) + p.ch;
  return text.slice(0, offset(plan.from)) + plan.insert + text.slice(offset(plan.to));
}

const AB = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]";
const GAB = "![[a.jpg]]\n![[b.jpg]]";

test("rangeText reads one line, several lines and an empty range", () => {
  const lines = ["abc", "def", "ghi"];
  assert.equal(rangeText(lines, { line: 0, ch: 1 }, { line: 0, ch: 3 }), "bc");
  assert.equal(rangeText(lines, { line: 0, ch: 2 }, { line: 2, ch: 1 }), "c\ndef\ng");
  assert.equal(rangeText(lines, { line: 1, ch: 1 }, { line: 1, ch: 1 }), "");
});

test("a selection is widened to whole collages and to whole quoted lines; a cursor is left alone", () => {
  const lines = ["text", "> [!collage]", "> ![[a.jpg]]", "> ![[b.jpg]]", "after"];
  assert.deepEqual(draftSelectionRange(lines, { line: 2, ch: 3 }, { line: 2, ch: 5 }, true), { from: { line: 1, ch: 0 }, to: { line: 3, ch: 12 } });
  assert.deepEqual(draftSelectionRange(lines, { line: 0, ch: 1 }, { line: 4, ch: 2 }, true), { from: { line: 0, ch: 1 }, to: { line: 4, ch: 2 } });
  assert.deepEqual(draftSelectionRange(lines, { line: 2, ch: 3 }, { line: 2, ch: 3 }, false), { from: { line: 2, ch: 3 }, to: { line: 2, ch: 3 } });
  // A quoted line that is not a collage is taken whole too.
  assert.deepEqual(draftSelectionRange(["> note", "x"], { line: 0, ch: 3 }, { line: 0, ch: 4 }, true), { from: { line: 0, ch: 0 }, to: { line: 0, ch: 6 } });
});

test("an unchanged selection whose images are all used is replaced by the block", () => {
  assert.equal(insert(`Intro\n\n«${GAB}»\n\nOutro`, AB), `Intro\n\n${AB}\n\nOutro`);
  // Text directly above and below gets a blank line.
  assert.equal(insert(`Intro\n«${GAB}»\nOutro`, AB), `Intro\n\n${AB}\n\nOutro`);
});

test("a partly used selection keeps the unused images, after the block", () => {
  const block = "> [!collage]\n> ![[a.jpg]]\n> ![[c.jpg]]";
  assert.equal(insert(`Intro\n\n«![[a.jpg]]\n![[b.jpg]]»\n\nOutro`, block), `Intro\n\n${block}\n\n![[b.jpg]]\n\nOutro`);
});

test("the selection's text other than images stays in the note", () => {
  assert.equal(insert(`«![[a.jpg]]\nwords\n![[b.jpg]]»`, AB), `${AB}\n\nwords`);
});

test("a selection that changed while the dialog was open is left whole, and the block goes below it", () => {
  const then = `Intro\n«${GAB}»\nOutro`;
  const now = `Intro\n«![[a.jpg]]\n![[z.jpg]]»\nOutro`;
  assert.equal(insert(now, AB, then), `Intro\n![[a.jpg]]\n![[z.jpg]]\n\n${AB}\n\nOutro`);
  // The selection cleared meanwhile: the block goes at the cursor, and nothing is taken out.
  assert.equal(insert(`Intro\n${GAB}\n^\nOutro`, AB, `Intro\n«${GAB}»\n\nOutro`), `Intro\n${GAB}\n\n${AB}\n\nOutro`);
});

test("a selection none of whose images are used is left whole, with the block below it", () => {
  assert.equal(insert(`«${GAB}»\n\nOutro`, "![[x.jpg]]\n![[y.jpg]]"), `${GAB}\n\n![[x.jpg]]\n![[y.jpg]]\n\nOutro`);
});

test("a bare cursor inside a quote, table or code block puts the block after it", () => {
  assert.equal(insert("> quo^te\n> more\nafter", AB), `> quote\n> more\n\n${AB}\n\nafter`);
  assert.equal(insert("| a | b |\n| --- | --- |\n| 1 ^| 2 |\n\nafter", AB), `| a | b |\n| --- | --- |\n| 1 | 2 |\n\n${AB}\n\nafter`);
  assert.equal(insert("```\nco^de\n```\nafter", AB), `\`\`\`\ncode\n\`\`\`\n\n${AB}\n\nafter`);
});

test("a cursor inside a collage puts the new block after the collage, not inside it", () => {
  assert.equal(insert("> [!collage]\n> ![[a.jpg]]\n> ![[b^.jpg]]\nafter", GAB), `${AB}\n\n${GAB}\n\nafter`);
});

test("a block at the very start or end of the note", () => {
  assert.equal(insert("^Text", AB), `${AB}\n\nText`);
  assert.equal(insert("^", AB), AB);
  assert.equal(insert("Text^", AB), `Text\n\n${AB}`);
  assert.equal(insert("Text\n^", AB), `Text\n\n${AB}`);
  assert.equal(insert(`«${GAB}»`, AB), AB);
});

test("a cursor mid-line splits the line with blank lines around the block", () => {
  assert.equal(insert("one ^two", AB), `one \n\n${AB}\n\ntwo`);
});

test("a selection inside a collage takes the whole collage", () => {
  const note = `Intro\n\n> [!collage]\n> ![[a.jpg]]\n> «![[b.jpg]]»\n\nOutro`;
  assert.equal(insert(note, "![[a.jpg]]\n![[b.jpg]]"), `Intro\n\n${GAB}\n\nOutro`);
});

// A single image goes in by the same rules as a block (PAT-202).
const ONE = "![[new.jpg|Hi]]";

test("a single image is one line, apart from the text, gallery or picture it is put next to", () => {
  assert.equal(insert("^", ONE), ONE);
  assert.equal(insert("Intro\n\n^\n\nOutro", ONE), `Intro\n\n${ONE}\n\nOutro`);
  assert.equal(insert("one ^two", ONE), `one \n\n${ONE}\n\ntwo`);
  assert.equal(insert(`${GAB}\n^`, ONE), `${GAB}\n\n${ONE}`);
  assert.equal(insert(`^${GAB}`, ONE), `${ONE}\n\n${GAB}`);
  assert.equal(insert("![[a.jpg]]^", ONE), `![[a.jpg]]\n\n${ONE}`);
  assert.equal(insert("![[a.j^pg]]\nText", ONE), `![[a.jpg]]\n\n${ONE}\n\nText`);
});

test("a single image never joins a neighbouring gallery, with either same-line setting", () => {
  for (const note of [`${GAB}\n^`, `^${GAB}`, `${GAB}\n^\n${GAB}`, "![[a.jpg]]^"]) {
    const lines = insert(note, ONE).split("\n");
    for (const sameLine of [false, true]) {
      const line = lines.indexOf(ONE);
      assert.ok(!findImageRuns(lines, sameLine).some((r) => r.startLine <= line && line <= r.endLine), note);
    }
  }
});

test("a single image is put after a collage, table, code block or the properties, not inside", () => {
  assert.equal(insert("> [!collage]\n> ![[a.jpg]]\n> ![[b^.jpg]]\nafter", ONE), `${AB}\n\n${ONE}\n\nafter`);
  assert.equal(insert("| a | b |\n| --- | --- |\n| 1 ^| 2 |", ONE), `| a | b |\n| --- | --- |\n| 1 | 2 |\n\n${ONE}`);
  assert.equal(insert("```\nco^de\n```", ONE), `\`\`\`\ncode\n\`\`\`\n\n${ONE}`);
  assert.equal(insert("---\ntags^: x\n---\nText", ONE), `---\ntags: x\n---\n\n${ONE}\n\nText`);
});

test("one selected image that stays in the draft is written back once, where it was", () => {
  assert.equal(insert("Intro\n\n«![[a.jpg|Hi]]»\n\nOutro", "![[a.jpg|Hello]]"), "Intro\n\n![[a.jpg|Hello]]\n\nOutro");
});
