// A list item and everything under it is one block (PAT-270): a picture, gallery or collage put into the note, or
// moved in it, never lands inside one, where the lines below it would leave the list or turn into code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dropPicture, dropTargets } from "../src/core/drop.ts";
import { planDraftInsert } from "../src/core/insertPlan.ts";
import { lineKinds, listItems } from "../src/core/noteStructure.ts";
import { movePicture } from "../src/core/regroup.ts";
import { selectedEmbeds } from "../src/core/selection.ts";
import { readNote } from "./read-note.ts";

const NEW = "> [!collage]\n> ![[n.jpg]]\n> ![[m.jpg]]";

/** The note after inserting NEW with the cursor at `line`, `ch`, nothing selected. */
function insertAt(text: string, line: number, ch: number): string {
  const lines = text.split("\n");
  const at = { line, ch };
  const plan = planDraftInsert({ note: readNote(lines), from: at, to: at, selected: false, original: "", block: NEW, sources: [], placed: [] });
  const offset = (p: { line: number; ch: number }) => lines.slice(0, p.line).join("\n").length + (p.line ? 1 : 0) + p.ch;
  return text.slice(0, offset(plan.from)) + plan.insert + text.slice(offset(plan.to));
}

/** `insertAt` with ^ at the cursor. */
function insert(marked: string): string {
  const before = marked.slice(0, marked.indexOf("^")).split("\n");
  return insertAt(marked.replace("^", ""), before.length - 1, before[before.length - 1].length);
}

const LISTS = [
  "- one\n\t- two\n\t\t- three\n\t- four\n- five",
  "- one\n  - two\n    - three\n  - four\n- five",
  "- one\n    - two\n        - three\n    - four\n- five",
  "1. one\n\n    two words\n\n    three words\n2. four\n\n    five words",
  "- one\n\n\ttwo words\n\n\t- three\n\n\t\tfour words\n\n- five",
  "- one\n  > two words\n  > three\n\n  four words\n- five",
  "- one\n  ```\n  two words\n  ```\n  three\n- four",
  "- ```\n  one\n  ```\n  two words\n\n  three\n- four",
  "- one\n  | a | b |\n  | - | - |\n  | c | d |\n\n  two\n- three",
  "- [ ] one\n\t- [x] two\n\n\t\t    three\n- [ ] four",
  " - one\n   two words\n - three\n   - four",
  "- one\ngoes on\n\nText.\n\n1) two\n\n     three",
];

/** The kind of each of the list's own lines in `text`; every line of LISTS is told apart by its words or marks. */
function kindsOf(text: string, list: string): string[] {
  const lines = text.split("\n");
  const kinds = lineKinds(lines);
  return list.split("\n").filter((l) => l.trim()).map((l) => `${l}: ${kinds[lines.indexOf(l)] ?? "gone"}`);
}

test("listItems: each outermost item with all that is under it", () => {
  const items = (text: string) => listItems(text.split("\n"), lineKinds(text.split("\n"))).map(({ start, end }) => [start, end]);
  assert.deepEqual(items("Text\n\n- a\n\t- b\n\n\tc\n- d\n\nEnd"), [[2, 5], [6, 6]]);
  assert.deepEqual(items("- ```\n  x\n  ```\n  more\n- b"), [[0, 3], [4, 4]]);
  // Code under an item that never closes is not part of it; code the item starts with is, to the end of the note.
  assert.deepEqual(items("- a\n  b\n  ```\n  c"), [[0, 1]]);
  assert.deepEqual(items("- a\n- ```\n  c\n\nd"), [[0, 0], [1, 4]]);
  assert.deepEqual(items("Text\n\n    - code"), []);
});

test("insert at any cursor position in a list: every line of it stays what it was", () => {
  for (const list of LISTS) {
    const text = `Before.\n\n${list}\n\nAfter.`;
    const lines = text.split("\n");
    for (let line = 2; line < lines.length - 2; line++) {
      for (let ch = 0; ch <= lines[line].length; ch++) {
        const after = insertAt(text, line, ch);
        assert.ok(after.includes(`\n\n${NEW}\n\n`), `the block stands on its own: ${JSON.stringify(after)}`);
        // The one paragraph in LISTS outside a list may be cut at the cursor, as text is anywhere.
        if (lines[line] === "Text.") continue;
        assert.deepEqual(kindsOf(after, list), kindsOf(text, list), `${JSON.stringify(list)} at ${line}:${ch}`);
      }
    }
  }
});

test("insert in a list: after the whole item, before it at its very start, and at the cursor elsewhere", () => {
  assert.equal(insert("- Day one^\n\t- walked\n\t- ate\n- Day two"), `- Day one\n\t- walked\n\t- ate\n\n${NEW}\n\n- Day two`);
  assert.equal(insert("- Day one\n\t- wal^ked\n\t- ate\n- Day two"), `- Day one\n\t- walked\n\t- ate\n\n${NEW}\n\n- Day two`);
  assert.equal(insert("- one\n^- two"), `- one\n\n${NEW}\n\n- two`);
  assert.equal(insert("- one^\n- two"), `- one\n\n${NEW}\n\n- two`);
  assert.equal(insert("- one\n^\n- two"), `- one\n\n${NEW}\n\n- two`);
  assert.equal(insert("- one\n^\n\t- two\n\nEnd"), `- one\n\n\t- two\n\n${NEW}\n\nEnd`);
  assert.equal(insert("Some wo^rds.\n\n- one"), `Some wo\n\n${NEW}\n\nrds.\n\n- one`);
  assert.equal(insert("- one\n\nText.^"), `- one\n\nText.\n\n${NEW}`);
});

test("moving and dragging a picture past or near a list: every line of it stays what it was", () => {
  const g = { sameLine: true };
  for (const list of LISTS) {
    for (const [text, line] of [[`![[x.jpg]]\n\n${list}\n\nEnd.`, 0], [`Top.\n\n${list}\n\n![[x.jpg]]`, 3 + list.split("\n").length],
      [`![[y.jpg]]\n![[x.jpg]]\n\n${list}\n\nEnd.`, 1]] as const) {
      const index = readNote(text);
      const at = { line, index: 0 };
      const results = dropTargets(index, at, g).map((t) => dropPicture(index, at, g, t));
      results.push(movePicture(index, at, g, 1), movePicture(index, at, g, -1));
      const notes = results.flatMap((r) => (r ? [r.lines.join("\n")] : []));
      assert.ok(notes.length > 0);
      for (const after of notes) assert.deepEqual(kindsOf(after, list), kindsOf(text, list), JSON.stringify(after));
    }
  }
});

test("a picture moves past a whole list item, and is not offered a place inside one", () => {
  const text = "![[x.jpg]]\n\n1. First step\n\n    The words.\n\nEnd.";
  const down = movePicture(readNote(text), { line: 0, index: 0 }, null, 1);
  assert.equal(down?.lines.join("\n"), "1. First step\n\n    The words.\n\n![[x.jpg]]\n\nEnd.");
  assert.deepEqual(dropTargets(readNote(text), { line: 0, index: 0 }, null), [{ kind: "line", line: 6 }, { kind: "line", line: 7 }]);
  const back = movePicture(readNote(down!.lines), { line: 4 + 0, index: 0 }, null, -1);
  assert.equal(back?.lines.join("\n"), text);
});

test("text far in under a picture stays text when the picture moves away", () => {
  const down = movePicture(readNote("Top.\n\n![[x.jpg]]\n    far in\n    and on\n\nEnd."), { line: 2, index: 0 }, null, 1);
  assert.deepEqual(lineKinds(down!.lines).filter((k) => k === "code"), []);
  assert.ok(down!.lines.join("\n").includes("far in\n    and on"));
});

test("insert: a line that keeps some of its pictures keeps its indentation, and the item stays whole (PAT-273)", () => {
  const some = (text: string, from: number, to: number, placed: number[]) => {
    const lines = text.split("\n");
    const original = lines.slice(from, to + 1).join("\n");
    const sources = selectedEmbeds(original, lineKinds(lines).slice(from, to + 1)).map((e) => ({ text: e.text, key: e.target }));
    const plan = planDraftInsert({
      note: readNote(lines), from: { line: from, ch: 0 }, to: { line: to, ch: lines[to].length }, selected: true, original,
      block: NEW, sources, placed: placed.map((i) => sources[i]),
    });
    return [...lines.slice(0, plan.from.line), plan.insert, ...lines.slice(plan.to.line + 1)].join("\n");
  };
  for (const pad of ["    ", "\t", "   "]) {
    const item = (pictures: string) => `1. item\n\n${pad}${pictures}\n\n${pad}More words.`;
    const y = `\n${pad}![[y.jpg]]`;
    assert.equal(some(item(`![[x.jpg]] ![[b.jpg]]${y}`), 2, 3, [0, 2]), `${item("![[b.jpg]]")}\n\n${NEW}`);
    assert.equal(some(item(`![[b.jpg]] ![[x.jpg]]${y}`), 2, 3, [1, 2]), `${item("![[b.jpg]]")}\n\n${NEW}`);
    // Between two that stay, and with their own spacing kept.
    assert.equal(some(item(`![[b.jpg]]  ![[c.jpg]] ![[x.jpg]] ![[d.jpg]]${y}`), 2, 3, [2, 4]), `${item("![[b.jpg]]  ![[c.jpg]] ![[d.jpg]]")}\n\n${NEW}`);
  }
});

test("insert: in the indentation of a list's first item, the block goes above the item", () => {
  assert.equal(insert(" ^- one\n - two"), `${NEW}\n\n - one\n - two`);
});
