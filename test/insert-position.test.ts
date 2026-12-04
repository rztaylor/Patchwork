import test from "node:test";
import assert from "node:assert/strict";
import { safeInsertPosition } from "../src/core/selection.ts";

/** `^` marks the cursor; returns the text with the mark where the block would go. */
function moved(marked: string): string {
  const before = marked.slice(0, marked.indexOf("^")).split("\n");
  const lines = marked.replace("^", "").split("\n");
  const to = safeInsertPosition(lines, { line: before.length - 1, ch: before[before.length - 1].length });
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
