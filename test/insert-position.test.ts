import test from "node:test";
import assert from "node:assert/strict";
import { safeInsertPosition } from "../src/core/selection.ts";
import { readNote } from "./read-note.ts";

/** `^` marks the cursor; returns the text with the mark where the block would go. */
function moved(marked: string): string {
  const before = marked.slice(0, marked.indexOf("^")).split("\n");
  const lines = marked.replace("^", "").split("\n");
  const to = safeInsertPosition(readNote(lines), { line: before.length - 1, ch: before[before.length - 1].length });
  lines[to.line] = lines[to.line].slice(0, to.ch) + "^" + lines[to.line].slice(to.ch);
  return lines.join("\n");
}

test("ordinary positions stay where they are", () => {
  for (const s of ["^", "one ^two", "text^\nmore", "^![[a.jpg]]", "![[a.jpg]]^", "- item^", "^> [!collage]\n> ![[a.jpg]]", "^```\ncode\n```", "```\ncode\n```^"]) assert.equal(moved(s), s);
});

test("a cursor inside a collage or other quote block goes after the whole block", () => {
  assert.equal(moved("> [!collage]\n> ![[x.jpg]]^\n> ![[y.jpg]]\ntext"), "> [!collage]\n> ![[x.jpg]]\n> ![[y.jpg]]^\ntext");
  assert.equal(moved("> [!col^lage]\n> ![[x.jpg]]"), "> [!collage]\n> ![[x.jpg]]^");
});

test("a cursor inside an image link goes to the end of its line", () => {
  assert.equal(moved("![[x.j^pg]] after"), "![[x.jpg]] after^");
  assert.equal(moved("a ![b](c^.png)"), "a ![b](c.png)^");
});

test("a cursor inside a code block goes after it, or before one that never closes", () => {
  assert.equal(moved("```\nco^de\n```\ntext"), "```\ncode\n```^\ntext");
  assert.equal(moved("``^`\ncode\n```"), "```\ncode\n```^");
  assert.equal(moved("text\n```\nco^de"), "text\n^```\ncode");
});

test("a cursor in or before frontmatter goes after it", () => {
  assert.equal(moved("---\na: 1^\n---\ntext"), "---\na: 1\n---^\ntext");
  assert.equal(moved("^---\n---"), "---\n---^");
  assert.equal(moved("---\n---\nte^xt"), "---\n---\nte^xt");
});

test("a cursor inside a table goes after its last row", () => {
  const table = "| a | b |\n| --- | :-: |\n| 1 | 2 |";
  assert.equal(moved("| a | b |\n| --- | :-: |\n| 1 ^| 2 |\n\ntext"), `${table}^\n\ntext`);
  assert.equal(moved("| a^ | b |\n| --- | :-: |\n| 1 | 2 |"), `${table}^`);
  assert.equal(moved("a | b\n--|--\n1 | ^2\ntext"), "a | b\n--|--\n1 | 2^\ntext");
  assert.equal(moved(`^${table}`), `^${table}`);
  assert.equal(moved(`${table}^`), `${table}^`);
});

test("pipes without a delimiter row are not a table", () => {
  for (const s of ["a | ^b", "![[a.jpg|Cap]] te^xt\n![[b.jpg]]", "a | ^b\n---"]) assert.equal(moved(s), s);
});

test("rows with pipes but no delimiter row between them are not a table", () => {
  assert.equal(moved("a | b\nc | ^d\ntext"), "a | b\nc | ^d\ntext");
});

test("a delimiter row with no header row above it is not a table", () => {
  assert.equal(moved("text\n| --- | --- |\n| 1 ^| 2 |"), "text\n| --- | --- |\n| 1 ^| 2 |");
});

test("a table with no body rows ends at its delimiter row", () => {
  assert.equal(moved("| a^ | b |\n| --- | --- |\ntext"), "| a | b |\n| --- | --- |^\ntext");
});

test("a cursor above or below a table stays", () => {
  const table = "| a | b |\n| --- | --- |\n| 1 | 2 |";
  assert.equal(moved(`${table}\n\nte^xt`), `${table}\n\nte^xt`);
  assert.equal(moved(`${table}\nte^xt`), `${table}\nte^xt`);
  assert.equal(moved(`te^xt\n\n${table}`), `te^xt\n\n${table}`);
});

test("in a note with two tables, a cursor goes after the table it is in and nowhere else", () => {
  const one = "| a | b |\n| --- | --- |\n| 1 | 2 |";
  const two = "| c | d |\n| --- | --- |\n| 3 | 4 |";
  assert.equal(moved(`${one}\n\ntext\n\n| c | d |\n| --- | --- |\n| 3 ^| 4 |\nend`), `${one}\n\ntext\n\n${two}^\nend`);
  assert.equal(moved(`| a | b |\n| --- | --- |\n| 1 ^| 2 |\n\n${two}`), `${one}^\n\n${two}`);
  assert.equal(moved(`${one}\n\nte^xt\n\n${two}`), `${one}\n\nte^xt\n\n${two}`);
});

test("a cursor above or below a quote block stays", () => {
  assert.equal(moved("> quote\n> more\n\nte^xt"), "> quote\n> more\n\nte^xt");
  assert.equal(moved("> quote\nte^xt"), "> quote\nte^xt");
  assert.equal(moved("te^xt\n> quote"), "te^xt\n> quote");
});

test("at the very start of a quote block's first line the cursor stays; anywhere else in it, it goes after", () => {
  assert.equal(moved("text\n^> quote\n> more\nafter"), "text\n^> quote\n> more\nafter");
  assert.equal(moved("text\n> ^quote\n> more\nafter"), "text\n> quote\n> more^\nafter");
  assert.equal(moved("text\n> quote\n^> more\nafter"), "text\n> quote\n> more^\nafter");
  assert.equal(moved("text\n> quote\n> ^more\nafter"), "text\n> quote\n> more^\nafter");
  assert.equal(moved("text\n> quote\n> more^\nafter"), "text\n> quote\n> more^\nafter");
});

test("a cursor above or below a code block stays", () => {
  assert.equal(moved("te^xt\n```\ncode\n```"), "te^xt\n```\ncode\n```");
  assert.equal(moved("```\ncode\n```\nte^xt"), "```\ncode\n```\nte^xt");
  assert.equal(moved("```\ncode\n```\nt^\nmore"), "```\ncode\n```\nt^\nmore");
});

test("a cursor above a code block that never closes stays", () => {
  assert.equal(moved("te^xt\n```\ncode"), "te^xt\n```\ncode");
  assert.equal(moved("te^xt\n\n```js\ncode\nmore"), "te^xt\n\n```js\ncode\nmore");
});

test("the fence lines of a code block count as inside it, except the very start of the first and end of the last", () => {
  assert.equal(moved("text\n^```\ncode\n```"), "text\n^```\ncode\n```");
  assert.equal(moved("text\n```^\ncode\n```"), "text\n```\ncode\n```^");
  assert.equal(moved("text\n```\ncode\n^```\nmore"), "text\n```\ncode\n```^\nmore");
  assert.equal(moved("text\n```\ncode\n``^`\nmore"), "text\n```\ncode\n```^\nmore");
  assert.equal(moved("text\n```\ncode\n```^\nmore"), "text\n```\ncode\n```^\nmore");
});

test("a cursor on the first line of a code block that never closes goes before it", () => {
  assert.equal(moved("text\n```^\ncode"), "text\n^```\ncode");
  assert.equal(moved("text\n^```\ncode"), "text\n^```\ncode");
});

test("with a closed code block above an unclosed one, a cursor in the second goes before the second", () => {
  assert.equal(moved("```\na\n```\ntext\n```\nco^de"), "```\na\n```\ntext\n^```\ncode");
  assert.equal(moved("```\na\n```\nte^xt\n```\ncode"), "```\na\n```\nte^xt\n```\ncode");
});

test("in a note with two code blocks, a cursor goes after the one it is in", () => {
  assert.equal(moved("```\na\n```\ntext\n```\nb^\n```\nend"), "```\na\n```\ntext\n```\nb\n```^\nend");
});

test("a cursor on the frontmatter's closing line goes to its end", () => {
  assert.equal(moved("---\na: 1\n^---\ntext"), "---\na: 1\n---^\ntext");
});

test("a fence-like line inside frontmatter does not start a code block", () => {
  assert.equal(moved("---\n```\n---\nte^xt"), "---\n```\n---\nte^xt");
});

test("a cursor just before or just after an image link stays", () => {
  assert.equal(moved("![[a.jpg]]^ after"), "![[a.jpg]]^ after");
  assert.equal(moved("before ^![[a.jpg]] after"), "before ^![[a.jpg]] after");
});

test("a code fence right under a table ends the table, even with a pipe in its label (PAT-124)", () => {
  const table = ["| a | b |", "| --- | --- |"];
  // Never closed: a cursor at the start of the fence stays before it, not at its end inside the code.
  assert.deepEqual(safeInsertPosition(readNote([...table, "```js|x", "code"]), { line: 2, ch: 0 }), { line: 2, ch: 0 });
  // Closed further down: the same, and a cursor inside the code goes after the block.
  const closed = [...table, "```js|x", "code", "```", "After."];
  assert.deepEqual(safeInsertPosition(readNote(closed), { line: 2, ch: 0 }), { line: 2, ch: 0 });
  assert.deepEqual(safeInsertPosition(readNote(closed), { line: 3, ch: 2 }), { line: 4, ch: 3 });
  // The table itself still ends at its last row.
  assert.deepEqual(safeInsertPosition(readNote([...table, "| 1 | 2 |", "~~~|", "x", "~~~"]), { line: 2, ch: 3 }), { line: 2, ch: 9 });
});

test("indented code that holds a fence is not a fenced block (PAT-222)", () => {
  assert.equal(moved("text\n\n    ```\nmo^re\n"), "text\n\n    ```\nmo^re\n");
  // Up to three spaces in, it is a fence.
  assert.equal(moved("text\n\n   ```\nco^de\n   ```\n"), "text\n\n   ```\ncode\n   ```^\n");
});

test("a fence in a list item, closed by an unindented line, goes on as code: the block goes above it (PAT-222)", () => {
  assert.equal(moved("- item\n  ```\n  co^de\n```\n\nEnd"), "- item\n^  ```\n  code\n```\n\nEnd");
  assert.equal(moved("- item\n  ```\n  code\n```\n\nEn^d"), "- item\n^  ```\n  code\n```\n\nEnd");
  assert.equal(moved("- item\n  ```\n  co^de\n```\nx\n```\nEnd"), "- item\n^  ```\n  code\n```\nx\n```\nEnd");
  assert.equal(moved("- item\n  ```\n  co^de\n  ```\nEnd"), "- item\n  ```\n  code\n  ```^\nEnd");
});

test("a first line of --- that nothing closes hides no code block or table below it", () => {
  assert.equal(moved("---\n```\nco^de\n```\n"), "---\n```\ncode\n```^\n");
  assert.equal(moved("---\n| a | b |\n|---|---|\n| 1 |^ 2 |\n```|\nx\n```"), "---\n| a | b |\n|---|---|\n| 1 | 2 |^\n```|\nx\n```");
});

test("a cursor in a code block that never closes, on the note's first line, goes before it", () => {
  assert.equal(moved("```\nco^de"), "^```\ncode");
});

test("safeInsertPosition: a line is not cut where its first part would open a code fence (PAT-222)", () => {
  const at = (text: string, line: number, ch: number) => safeInsertPosition(readNote(text), { line, ch });
  assert.deepEqual(at("```npm i``` now\nmore", 0, 6), { line: 0, ch: 15 });
  // In a list item, after all of it (PAT-270).
  assert.deepEqual(at("- ```npm i``` now\n  more", 0, 8), { line: 1, ch: 6 });
  assert.deepEqual(at("```npm i``` now", 0, 11), { line: 0, ch: 11 });
  assert.deepEqual(at("```npm i``` now", 0, 0), { line: 0, ch: 0 });
  assert.deepEqual(at("Text ```npm i``` now", 0, 10), { line: 0, ch: 10 });
});

test("safeInsertPosition: in the indentation of indented code, the block goes above the line (PAT-222)", () => {
  assert.deepEqual(safeInsertPosition(readNote(["", "\t```", "\tx"]), { line: 1, ch: 1 }), { line: 1, ch: 0 });
  assert.deepEqual(safeInsertPosition(readNote(["a", "", "    code"]), { line: 2, ch: 3 }), { line: 2, ch: 0 });
  // Not where the line is no code: that one is in a list item, which it goes after (PAT-270).
  assert.deepEqual(safeInsertPosition(readNote(["- a", "  b"]), { line: 1, ch: 2 }), { line: 1, ch: 3 });
});

test("a cursor in code that starts on a list marker's own line goes below it, or above the item if it never closes (PAT-222)", () => {
  assert.equal(moved("- ```\n  co^de\n```\ny"), "- ```\n  code\n```^\ny");
  assert.equal(moved("- [ ] ```bash\n  co^de\n  ```\ny"), "- [ ] ```bash\n  code\n  ```^\ny");
  assert.equal(moved("- ```\n  co^de\n\ny"), "^- ```\n  code\n\ny");
  assert.equal(moved("- ```\n  code\n```\ny^"), "- ```\n  code\n```\ny^");
});

test("a list item right below a table, whose code has a label with a pipe, is no row of it (PAT-222)", () => {
  assert.equal(moved("| a | b |\n|---|---|\n| 1 |^ 2 |\n- ```a|b\n  x\n  ```"), "| a | b |\n|---|---|\n| 1 | 2 |^\n- ```a|b\n  x\n  ```");
});
