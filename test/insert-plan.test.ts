import test from "node:test";
import assert from "node:assert/strict";
import { draftSelection, draftSelectionRange, planDraftInsert, rangeText } from "../src/core/insertPlan.ts";
import { findEmbedSpans } from "../src/core/embed.ts";
import { findImageRuns } from "../src/core/galleryRuns.ts";
import type { Position } from "../src/core/selection.ts";
import { readNote } from "./read-note.ts";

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
  const r = draftSelectionRange(readNote(n.lines), n.from, n.to, n.selected);
  const { text: original, embeds } = n.selected ? draftSelection(readNote(n.lines), r.from, r.to) : { text: "", embeds: [] };
  return { original, sources: embeds.map((e) => ({ key: e.target, text: e.text })) };
}

/** Insert `block` into `now` (marked) for a dialog opened on `then` (marked); the note afterwards. */
function insert(now: string, block: string, then = now): string {
  const n = parse(now);
  const plan = planDraftInsert({ ...n, note: readNote(n.lines), ...opened(then), block, placed: placedOf(block) });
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
  assert.deepEqual(draftSelectionRange(readNote(lines), { line: 2, ch: 3 }, { line: 2, ch: 5 }, true), { from: { line: 1, ch: 0 }, to: { line: 3, ch: 12 } });
  assert.deepEqual(draftSelectionRange(readNote(lines), { line: 0, ch: 1 }, { line: 4, ch: 2 }, true), { from: { line: 0, ch: 1 }, to: { line: 4, ch: 2 } });
  assert.deepEqual(draftSelectionRange(readNote(lines), { line: 2, ch: 3 }, { line: 2, ch: 3 }, false), { from: { line: 2, ch: 3 }, to: { line: 2, ch: 3 } });
  // A quoted line that is not a collage is taken whole too.
  assert.deepEqual(draftSelectionRange(readNote(["> note", "x"]), { line: 0, ch: 3 }, { line: 0, ch: 4 }, true), { from: { line: 0, ch: 0 }, to: { line: 0, ch: 6 } });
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

/** The selected pictures the dialog opens with. */
const taken = (marked: string) => opened(marked).sources.map((e) => e.key);

test("pictures selected in code or the properties are not taken, read from the whole note (PAT-222)", () => {
  // Indented code, also when the selection starts part-way through its first line.
  assert.deepEqual(taken("Text\n\n«    ![[x.jpg]]\n    ![[y.jpg]]\n\n![[a.jpg]]»"), ["a.jpg"]);
  assert.deepEqual(taken("Text\n\n    «![[x.jpg]]\n    ![[y.jpg]]»"), []);
  // A fence opened above the selection, closed in it, below it or never.
  assert.deepEqual(taken("```\n«![[x.jpg]]\n```\n![[a.jpg]]»"), ["a.jpg"]);
  assert.deepEqual(taken("```\n«![[x.jpg]]»\n```"), []);
  assert.deepEqual(taken("```\n«![[x.jpg]]\n> [!collage]\n> ![[y.jpg]]»"), []);
  assert.deepEqual(taken("---\n«![[x.jpg]]\n---\n![[a.jpg]]»"), ["a.jpg"]);
  // A first line of --- that nothing closes is a divider in Reading view.
  assert.deepEqual(taken("---\n«![[a.jpg]]»"), ["a.jpg"]);
  // Deep indentation that continues a paragraph is not code, though the selected lines alone would be.
  assert.deepEqual(taken("Text\n«    ![[a.jpg]]\n    ![[b.jpg]]»"), ["a.jpg", "b.jpg"]);
  // A picture picked out of a line of text, as before.
  assert.deepEqual(taken("Text «![[a.jpg]]» more"), ["a.jpg"]);
});

test("the pictures taken out are the used ones, whatever was skipped before, between and after them (PAT-222)", () => {
  const x = "    ![[x.jpg]]";
  assert.equal(
    insert(`Text\n\n«${x}\n\n![[a.jpg]]\n\n${x}\n\n![[b.jpg]]\n\n${x}»\n\nEnd`, AB),
    `Text\n\n${x}\n\n${AB}\n\n${x}\n\n\n${x}\n\nEnd`,
  );
  // The same file inside the code and outside: the one outside goes.
  assert.equal(insert("```\n«![[a.jpg]]\n```\n![[c.jpg]]\n![[a.jpg]]\n![[b.jpg]]»", AB), `\`\`\`\n![[a.jpg]]\n\`\`\`\n![[c.jpg]]\n\n${AB}`);
  assert.equal(insert("Text\n\n«    ![[a.jpg]]\n    ![[b.jpg]]»\n\nEnd", AB), `Text\n\n    ![[a.jpg]]\n    ![[b.jpg]]\n\n${AB}\n\nEnd`);
});

test("a selection that became code while the dialog was open is left whole (PAT-222)", () => {
  assert.equal(insert(`\`\`\`\n«${GAB}»\n\`\`\`\nEnd`, AB, `Text\n«${GAB}»\n\nEnd`), `\`\`\`\n${GAB}\n\`\`\`\n\n${AB}\n\nEnd`);
  // Or part of it did: the pictures are not the ones the dialog opened with.
  const then = `\`\`\`\n«![[x.jpg]]\n\`\`\`\n${GAB}»`;
  const now = `«![[x.jpg]]\n\`\`\`\n${GAB}»\n\`\`\``;
  assert.equal(insert(now, AB, then), `![[x.jpg]]\n\`\`\`\n${GAB}\n\`\`\`\n\n${AB}`);
});

test("text left at either end of the selection keeps its place beside the line next to it", () => {
  assert.equal(insert(`Intro\n«more\n${GAB}\nlast»\nOutro`, AB), `Intro\nmore\n\n${AB}\n\nlast\nOutro`);
  assert.equal(insert(`«${GAB}\n\`\`\`»\n![[x.jpg]]\n\`\`\``, AB), `${AB}\n\n\`\`\`\n![[x.jpg]]\n\`\`\``);
  // A blank line at the end of the selection is not lost between two paragraphs.
  assert.equal(insert(`Intro\n«\nmore\n${GAB}\nlast\n»\nOutro`, AB), `Intro\n\nmore\n\n${AB}\n\nlast\n\nOutro`);
  // Nor one inside it, next to a picture that has gone.
  assert.equal(insert("«![[a.jpg]]\nlast\n\n![[b.jpg]]»\nOutro", AB), `${AB}\n\nlast\n\nOutro`);
  assert.equal(insert("1. item\n«    ![[a.jpg]]\n    ![[b.jpg]]\n\n    more»", AB), `1. item\n\n    more\n\n${AB}`);
  assert.equal(insert(`Intro «more\n${GAB}»`, AB), `Intro more\n\n${AB}`);
  // A word the selection cuts stays whole.
  assert.equal(insert(`Te«xt\n${GAB}\nmo»re`, AB), `Text\n\n${AB}\n\nmore`);
  assert.equal(insert(`Text «${GAB}» more`, GAB), `Text \n\n${GAB}\n\n more`);
  assert.equal(insert(`Text «${GAB}» more`, AB), `Text \n\n${AB}\n\n more`);
});

test("pictures under a list item are taken, and the block goes after the item so the rest stays in it (PAT-222)", () => {
  assert.equal(insert("- item\n«  ![[a.jpg]]\n  ![[b.jpg]]»\n- next", AB), `- item\n\n${AB}\n\n- next`);
  // What the item goes on with, in the selection or below it, would be code or outside the list under the block.
  assert.equal(insert("1. item\n«    ![[a.jpg]]\n    ![[b.jpg]]»\n    more\n\n    last\n2. next", AB), `1. item\n    more\n\n    last\n\n${AB}\n\n2. next`);
  assert.equal(insert("1. item\n«    ![[a.jpg]]\n    ![[c.jpg]]\n    ![[b.jpg]]\n    more»", AB), `1. item\n    ![[c.jpg]]\n    more\n\n${AB}`);
  assert.equal(insert("1. item\n    «![[a.jpg]]\n    ![[b.jpg]]»\n    more", AB), `1. item\n    more\n\n${AB}`);
  assert.equal(insert("- item\n«  ![[a.jpg]]\n  ![[b.jpg]]»\n  - under\n  ```\ncode\n  ```\n\nEnd", AB), `- item\n  - under\n  \`\`\`\ncode\n  \`\`\`\n\n${AB}\n\nEnd`);
  assert.equal(insert("1. item\n«    ![[a.jpg]]»\n    more", "![[a.jpg|Hi]]"), "1. item\n    more\n\n![[a.jpg|Hi]]");
  // A selection that ends part-way through the item's text, or that starts below its first words.
  assert.equal(insert("1. item\n«    ![[a.jpg]]\n    ![[b.jpg]]\n    mo»re\n    last", AB), `1. item\n    more\n    last\n\n${AB}`);
  assert.equal(insert("- item\n  te«xt\n  ![[a.jpg]]\n  ![[b.jpg]]»\n  more", AB), `- item\n  text\n  more\n\n${AB}`);
  // Text straight after the last picture on its line: the pictures are still the ones taken.
  assert.equal(insert("- item\n«  ![[a.jpg]]\n  ![[b.jpg]]» tail", AB), `- item\n\n${AB}\n\n tail`);
  // A cursor in the item, or none of its pictures used: the block goes after the item, which is left alone (PAT-270).
  assert.equal(insert("- item\n  te^xt\n  more", AB), `- item\n  text\n  more\n\n${AB}`);
  assert.equal(insert("- item\n«  ![[a.jpg]]»\n\n  more", "![[x.jpg]]"), "- item\n  ![[a.jpg]]\n\n  more\n\n![[x.jpg]]");
  // Nested items belong to the outermost item, and the block goes after all of it; items beside it do not, however far in.
  assert.equal(insert("- a\n  - b\n«    ![[a.jpg]]\n    ![[b.jpg]]»\n  - c\n    more\n- d", AB), `- a\n  - b\n  - c\n    more\n\n${AB}\n\n- d`);
  assert.equal(insert(" - a\n«   ![[a.jpg]]\n   ![[b.jpg]]»\n - b\n - c\n\nEnd", AB), ` - a\n\n${AB}\n\n - b\n - c\n\nEnd`);
  // Text of the item above them in the selection stays above.
  assert.equal(insert("«- item\n  text\n  ![[a.jpg]]\n  ![[b.jpg]]»\n\nEnd", AB), `- item\n  text\n\n${AB}\n\nEnd`);
});

test("a block made from pictures under a list item never lands in a code fence (PAT-222)", () => {
  const item = "- item\n«  ![[a.jpg]]\n  ![[b.jpg]]»\n";
  // Closed in the item: after it.
  assert.equal(insert(`${item}  \`\`\`\n  code\n  \`\`\`\n  more\n\nEnd`, AB), `- item\n  \`\`\`\n  code\n  \`\`\`\n  more\n\n${AB}\n\nEnd`);
  // Obsidian reads an unindented closing line as a new fence, with all below it as code: the block goes above.
  assert.equal(insert(`${item}  \`\`\`\n  code\n\`\`\`\n\nEnd`, AB), `- item\n\n${AB}\n\n  \`\`\`\n  code\n\`\`\`\n\nEnd`);
  // Never closed: above it, not at the end of the note.
  assert.equal(insert(`${item}  text\n  \`\`\`\n  code\nEnd\n\nmore`, AB), `- item\n  text\n\n${AB}\n\n  \`\`\`\n  code\nEnd\n\nmore`);
  // The same with the fence in the selection.
  assert.equal(insert("- item\n«  ![[a.jpg]]\n  ![[b.jpg]]\n  ```\n  co»de\n```\n\nEnd", AB), `- item\n\n${AB}\n\n  \`\`\`\n  code\n\`\`\`\n\nEnd`);
});

test("a code fence on a list marker's own line takes nothing from the pictures around it (PAT-222)", () => {
  const steps = "1. ```bash\n   npm install\n   ```\n";
  assert.equal(insert(`${steps}\nText\n\n«![[a.jpg]]\n![[b.jpg]]»\n\nEnd`, AB), `${steps}\nText\n\n${AB}\n\nEnd`);
  // Also in a task, and with the closing line at the marker's own indentation.
  for (const code of ["- [ ] ```bash\n  npm i\n  ```\n", "- [x] ```\n  npm i\n  ```\n- [ ] next\n", "1. ```bash\nnpm i\n```\n"]) {
    assert.equal(insert(`${code}\nText\n\n«![[a.jpg]]\n![[b.jpg]]»\n\nEnd`, AB), `${code}\nText\n\n${AB}\n\nEnd`);
  }
  assert.equal(insert("- ```\n  x\n  ```\n«  ![[a.jpg]]\n  ![[b.jpg]]»\n  more\n- z", AB), `- \`\`\`\n  x\n  \`\`\`\n  more\n\n${AB}\n\n- z`);
  // Code nested in the item is part of it; a sibling item that starts with code is not.
  assert.equal(insert("- a\n«  ![[a.jpg]]\n  ![[b.jpg]]»\n  - ```\n    x\n    ```\n  more\n\nEnd", AB), `- a\n  - \`\`\`\n    x\n    \`\`\`\n  more\n\n${AB}\n\nEnd`);
  assert.equal(insert(" - a\n«   ![[a.jpg]]\n   ![[b.jpg]]»\n - ```\n   x\n   ```\n\nEnd", AB), ` - a\n\n${AB}\n\n - \`\`\`\n   x\n   \`\`\`\n\nEnd`);
  // A cursor in the code, or in its first line, puts the block after it.
  for (const at of ["1. ```ba^sh\n   npm\n   ```", "1. ```bash\n   n^pm\n   ```"]) {
    assert.equal(insert(`${at}\n\nText`, AB), `1. \`\`\`bash\n   npm\n   \`\`\`\n\n${AB}\n\nText`);
  }
});
