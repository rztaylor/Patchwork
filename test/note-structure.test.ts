// The one reading of a note's structure: what kind of line each line is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { codeLines, isParagraphLine, lineKinds } from "../src/core/noteStructure.ts";

const kinds = (text: string) => lineKinds(text.split("\n"));

test("lineKinds: text, blank lines, headings, rules and table rows", () => {
  assert.deepEqual(kinds("Text.\n\n## Title\nmore\n---\n| a | b |\n   \nend"), ["text", "blank", "heading", "text", "break", "break", "blank", "text"]);
  assert.deepEqual(kinds("#\n#tag\n####### seven\n***\n___\n--"), ["heading", "text", "text", "break", "break", "text"]);
});

test("lineKinds: the properties are read as the editor reads them", () => {
  assert.deepEqual(kinds("---\na: 1\n---\nBody"), ["properties", "properties", "properties", "text"]);
  // A first line of `---` never closed: the editor shows the whole note as properties.
  assert.deepEqual(kinds("---\na: 1\nBody"), ["properties", "properties", "properties"]);
  assert.deepEqual(kinds(""), ["blank"]);
  assert.deepEqual(lineKinds([]), []);
});

test("lineKinds: fenced code is code between its two fence lines, blank lines included", () => {
  assert.deepEqual(kinds("```js\n![[a.jpg]]\n\n# x\n```\nafter"), ["fence", "code", "code", "code", "fence", "text"]);
  // A shorter fence, or the other character, does not close it; a fence never closed runs to the end.
  assert.deepEqual(kinds("````\n```\n~~~~\n````\n~~~\n- x"), ["fence", "code", "code", "fence", "fence", "code"]);
  assert.deepEqual(kinds("  ```\ncode\n  ```"), ["fence", "code", "fence"]);
});

test("lineKinds: indented code is four columns or more, outside a list and not continuing a paragraph", () => {
  assert.deepEqual(kinds("Text.\n\n    ![[a.jpg]]\n    ![[b.jpg]]\n\nafter"), ["text", "blank", "code", "code", "blank", "text"]);
  assert.deepEqual(kinds("\t![[a.jpg]]\n  \tcode\n   x"), ["code", "code", "text"]);
  // Straight after a paragraph line it continues the paragraph; three columns are not enough.
  assert.deepEqual(kinds("Text.\n    ![[a.jpg]]\n\n   ![[b.jpg]]"), ["text", "text", "blank", "text"]);
  // Code goes on past a blank line while the lines stay indented.
  assert.deepEqual(kinds("\n    a\n\n    b\nc"), ["blank", "code", "blank", "code", "text"]);
  // A fence indented that far after a blank line is code itself, and opens nothing.
  assert.deepEqual(kinds("\n    ```\ntext"), ["blank", "code", "text"]);
  // No blank line is needed where there is no paragraph to continue: after a fence, a heading, a rule or a table.
  assert.deepEqual(kinds("- x\n```\n```\n    y\n\n    z"), ["container", "fence", "fence", "code", "blank", "code"]);
  assert.deepEqual(kinds("# H\n    y\n***\n    y\n| a |\n    y"), ["heading", "code", "break", "code", "break", "code"]);
  // Nor after a quote, as Obsidian reads it, also with a line continuing the quote between; less far in, it continues the quote.
  assert.deepEqual(kinds("> q\n    y\nend"), ["container", "code", "text"]);
  assert.deepEqual(kinds("> q\n   on\n    y"), ["container", "lazy", "code"]);
});

test("lineKinds: a list item and a quote line are a container, a line indented under an item is under it", () => {
  assert.deepEqual(kinds("- item\n  ![[a.jpg]]\n  ![[b.jpg]]"), ["container", "under", "under"]);
  assert.deepEqual(kinds("1. item\n    ![[a.jpg]]\n\n    ![[b.jpg]]\n\ttab"), ["container", "under", "blank", "under", "under"]);
  assert.deepEqual(kinds("* a\n+ b\n2) c\n   - d\n> q\n   > r"), ["container", "container", "container", "container", "container", "container"]);
  // Inside a list item even a heading or a rule is the item's.
  assert.deepEqual(kinds("- item\n  ## h\n  ---"), ["container", "container", "container"]);
  assert.deepEqual(kinds("- item\n  > q\n  - b\n  | a |\n  text"), ["container", "container", "container", "container", "under"]);
  // No marker without a space after it; an unindented line after a blank line is out of the list.
  assert.deepEqual(kinds("-item\n1.item\n- a\n\nout\n  in?"), ["text", "text", "container", "blank", "text", "text"]);
});

test("lineKinds: after a blank line, a line belongs to a list item only as far in as the item's text", () => {
  assert.deepEqual(kinds("- item\n\n  in\n\n out"), ["container", "blank", "under", "blank", "text"]);
  assert.deepEqual(kinds("1. item\n\n   in\n\n  out\n\n    code"), ["container", "blank", "under", "blank", "text", "blank", "code"]);
  assert.deepEqual(kinds("100. item\n\n    code\n\n     code"), ["container", "blank", "code", "blank", "code"]);
  assert.deepEqual(kinds("-   item\n\n   out"), ["container", "blank", "text"]);
  assert.deepEqual(kinds("-    item\n\n    code\n"), ["container", "blank", "code", "blank"]);
  // Text more than four columns from its marker is code in the item, which starts one column after the marker.
  assert.deepEqual(kinds("-     code\n\n  in"), ["container", "blank", "under"]);
  // Straight after the item's text any indentation will do, but not for a line that starts something of its own.
  assert.deepEqual(kinds("1. item\n on"), ["container", "under"]);
  assert.deepEqual(kinds("1. item\n  # H\n  text"), ["container", "heading", "text"]);
  assert.deepEqual(kinds("1. item\n  ***\n  text"), ["container", "break", "text"]);
  assert.deepEqual(kinds("1. item\n  ```\n  ```\n   text"), ["container", "fence", "fence", "text"]);
  // A new item sets how far in its own text is; an item under another keeps the outer one's.
  assert.deepEqual(kinds("1. a\n  - b\n\n   out\n\n    code"), ["container", "container", "blank", "text", "blank", "code"]);
  assert.deepEqual(kinds("- a\n  - b\n\n  in"), ["container", "container", "blank", "under"]);
});

test("lineKinds: a list goes on past its own code block and a line continuing it", () => {
  assert.deepEqual(kinds("- item\n  ```\n  x\n  ```\n  in\n\n    in"), ["container", "fence", "code", "fence", "under", "blank", "under"]);
  assert.deepEqual(kinds("- item\nlazy\n\n  in"), ["container", "lazy", "blank", "under"]);
  assert.deepEqual(kinds("- item\nlazy\n  in"), ["container", "lazy", "under"]);
  // A heading, or a quote after a blank line, ends it.
  assert.deepEqual(kinds("- item\n# H\n  out"), ["container", "heading", "text"]);
  assert.deepEqual(kinds("- item\n\n> quote\n\n  out"), ["container", "blank", "container", "blank", "text"]);
});

test("lineKinds: the caller may say where the body starts", () => {
  const lines = ["---", "a: 1", "```", "x", "```"];
  assert.deepEqual(lineKinds(lines, 0), ["break", "text", "fence", "code", "fence"]);
});

test("lineKinds: an unindented line straight after a list or quote line is lazy, until a blank line or a break", () => {
  assert.deepEqual(kinds("- item\n![[a.jpg]]\n![[b.jpg]]\n\n![[c.jpg]]"), ["container", "lazy", "lazy", "blank", "text"]);
  assert.deepEqual(kinds("> quote\n![[a.jpg]]\n## Title\n![[b.jpg]]"), ["container", "lazy", "heading", "text"]);
  assert.deepEqual(kinds("> quote\nlazy\n---\ntext\n> q\n| row |\ntext"), ["container", "lazy", "break", "text", "container", "break", "text"]);
  assert.deepEqual(kinds("> quote\n```\n```\ntext"), ["container", "fence", "fence", "text"]);
  assert.deepEqual(kinds("- item\n  under\nlazy\n   \ntext"), ["container", "under", "lazy", "blank", "text"]);
});

test("lineKinds: deeper than three characters, a marker starts nothing", () => {
  // Continuing a paragraph, such a line is the paragraph's text.
  assert.deepEqual(kinds("Text.\n    > not a quote\n    # not a heading\n    ---\nmore"), ["text", "text", "text", "text", "text"]);
});

test("isParagraphLine: only text and lazy lines", () => {
  const all = ["properties", "fence", "code", "blank", "container", "under", "lazy", "heading", "break", "text"] as const;
  assert.deepEqual(all.filter(isParagraphLine), ["lazy", "text"]);
  assert.equal(isParagraphLine(undefined), false);
});

test("codeLines: properties, fence lines and code, nothing else", () => {
  assert.deepEqual(codeLines("---\na: 1\n---\n```\nx\n```\n\n    y\n- z\n> q\ntext".split("\n")), [true, true, true, true, true, true, false, true, false, false, false]);
});
