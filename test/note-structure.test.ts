// The one reading of a note's structure: what kind of line each line is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fenceTracker, isCode, isParagraphLine, itemEnd, lineKinds, writingKinds } from "../src/core/noteStructure.ts";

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
  assert.deepEqual(kinds("```js\n![[a.jpg]]\n\n# x\n```\nafter"), ["fenceOpen", "code", "code", "code", "fenceClose", "text"]);
  // A shorter fence, or the other character, does not close it; a fence never closed runs to the end.
  assert.deepEqual(kinds("````\n```\n~~~~\n````\n~~~\n- x"), ["fenceOpen", "code", "code", "fenceClose", "fenceOpen", "code"]);
  assert.deepEqual(kinds("  ```\ncode\n  ```"), ["fenceOpen", "code", "fenceClose"]);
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
  // No blank line is needed after a fence or a heading.
  assert.deepEqual(kinds("- x\n```\n```\n    y\n\n    z"), ["item", "fenceOpen", "fenceClose", "code", "blank", "code"]);
  assert.deepEqual(kinds("# H\n    y\n    z"), ["heading", "code", "code"]);
  // After a rule, a table or a quote one is, in Live Preview.
  assert.deepEqual(kinds("***\n    y\n| a |\n    y"), ["break", "text", "break", "text"]);
  assert.deepEqual(kinds("> q\n    y\nend"), ["quote", "lazy", "lazy"]);
});

test("lineKinds: a list item, a quote, and what is indented under an item", () => {
  assert.deepEqual(kinds("- item\n  ![[a.jpg]]\n  ![[b.jpg]]"), ["item", "under", "under"]);
  assert.deepEqual(kinds("1. item\n    ![[a.jpg]]\n\n    ![[b.jpg]]\n\ttab"), ["item", "under", "blank", "under", "under"]);
  assert.deepEqual(kinds("* a\n+ b\n2) c\n   - d\n> q\n   > r"), ["item", "item", "item", "nested", "quote", "quote"]);
  // Inside a list item even a heading or a rule is the item's.
  assert.deepEqual(kinds("- item\n  ## h\n  ---"), ["item", "nested", "nested"]);
  assert.deepEqual(kinds("- item\n  > q\n  - b\n  | a |\n  text"), ["item", "nested", "nested", "nested", "under"]);
  assert.deepEqual(kinds("- a\n\t- b\n\t\t# c\n        d"), ["item", "nested", "nested", "under"]);
  // No marker without a space after it; an unindented line after a blank line is out of the list.
  assert.deepEqual(kinds("-item\n1.item\n- a\n\nout\n  in?"), ["text", "text", "item", "blank", "text", "text"]);
});

test("lineKinds: after a blank line, a line belongs to a list item only as far in as the item's text", () => {
  assert.deepEqual(kinds("- item\n\n  in\n\n out"), ["item", "blank", "under", "blank", "text"]);
  assert.deepEqual(kinds("1. item\n\n   in\n\n  out\n\n    code"), ["item", "blank", "under", "blank", "text", "blank", "code"]);
  assert.deepEqual(kinds("100. item\n\n    code\n\n     code"), ["item", "blank", "code", "blank", "code"]);
  assert.deepEqual(kinds("-   item\n\n   out"), ["item", "blank", "text"]);
  assert.deepEqual(kinds("-    item\n\n    code\n"), ["item", "blank", "code", "blank"]);
  // Text more than four columns from its marker is code in the item, which starts one column after the marker.
  assert.deepEqual(kinds("-     code\n\n  in"), ["item", "blank", "under"]);
  // Straight after the item's text any indentation will do, but not for a line that starts something of its own.
  assert.deepEqual(kinds("1. item\n on"), ["item", "under"]);
  assert.deepEqual(kinds("1. item\n  # H\n  text"), ["item", "heading", "text"]);
  assert.deepEqual(kinds("1. item\n  ***\n  text"), ["item", "break", "text"]);
  assert.deepEqual(kinds("1. item\n  ```\n  ```\n   text"), ["item", "fenceOpen", "fenceClose", "text"]);
  // A new item sets how far in its own text is; an item under another keeps the outer one's.
  assert.deepEqual(kinds("1. a\n  - b\n\n   out\n\n    code"), ["item", "item", "blank", "text", "blank", "code"]);
  assert.deepEqual(kinds("- a\n  - b\n\n  in"), ["item", "nested", "blank", "under"]);
});

test("lineKinds: a list goes on past its own code block, not past an unindented line", () => {
  assert.deepEqual(kinds("- item\n  ```\n  x\n  ```\n  in\n\n    in"), ["item", "fenceOpen", "code", "fenceClose", "under", "blank", "under"]);
  assert.deepEqual(kinds("- item\nlazy\n\n  out"), ["item", "lazy", "blank", "text"]);
  // An unindented line ends the list all the same.
  assert.deepEqual(kinds("- item\nlazy\n  in"), ["item", "lazy", "lazy"]);
  // A heading, or a quote after a blank line, ends it.
  assert.deepEqual(kinds("- item\n# H\n  out"), ["item", "heading", "text"]);
  assert.deepEqual(kinds("- item\n\n> quote\n\n  out"), ["item", "blank", "quote", "blank", "text"]);
});

test("lineKinds: the caller may say where the body starts", () => {
  const lines = ["---", "a: 1", "```", "x", "```"];
  assert.deepEqual(lineKinds(lines, 0), ["break", "text", "fenceOpen", "code", "fenceClose"]);
});

test("lineKinds: an unindented line straight after a list or quote line is lazy, until a blank line or a break", () => {
  assert.deepEqual(kinds("- item\n![[a.jpg]]\n![[b.jpg]]\n\n![[c.jpg]]"), ["item", "lazy", "lazy", "blank", "text"]);
  assert.deepEqual(kinds("> quote\n![[a.jpg]]\n## Title\n![[b.jpg]]"), ["quote", "lazy", "heading", "text"]);
  assert.deepEqual(kinds("> quote\nlazy\n---\ntext\n> q\n| row |\ntext"), ["quote", "lazy", "break", "text", "quote", "break", "text"]);
  assert.deepEqual(kinds("> quote\n```\n```\ntext"), ["quote", "fenceOpen", "fenceClose", "text"]);
  assert.deepEqual(kinds("- item\n  under\nlazy\n   \ntext"), ["item", "under", "lazy", "blank", "text"]);
});

test("lineKinds: a fence is closed only by a line indented as the one that opened it", () => {
  assert.deepEqual(kinds("- item\n  ```\n  x\n```\ny\n  ```\nz"), ["item", "fenceOpen", "code", "code", "code", "fenceClose", "text"]);
  assert.deepEqual(kinds("1. item\n   ```\n   x\n  ```\n   y"), ["item", "fenceOpen", "code", "code", "code"]);
  assert.deepEqual(kinds("- item\n  ```\ny\n  ```\n  in"), ["item", "fenceOpen", "code", "fenceClose", "under"]);
  assert.deepEqual(kinds("- item\n```\nx\n```\ny"), ["item", "fenceOpen", "code", "fenceClose", "text"]);
  assert.deepEqual(kinds("   ```\nx\n```\n   ```\ny"), ["fenceOpen", "code", "code", "fenceClose", "text"]);
  // A tab counts as the columns it covers.
  assert.deepEqual(kinds("- item\n\t```\n\tx\n    ```\n\tin"), ["item", "fenceOpen", "code", "fenceClose", "under"]);
});

test("lineKinds: a fence on a marker's own line is closed from the marker's indentation to four columns a list level", () => {
  const closed = (open: string, close: string) => kinds(`${open}\n${close}`).pop() === "fenceClose";
  assert.deepEqual([0, 4, 5].map((n) => closed("- ```", `${" ".repeat(n)}\`\`\``)), [true, true, false]);
  assert.deepEqual([1, 2, 4, 5].map((n) => closed("  - ```", `${" ".repeat(n)}\`\`\``)), [false, true, true, false]);
  assert.deepEqual([1, 2, 8, 9].map((n) => closed("- a\n  - ```", `${" ".repeat(n)}\`\`\``)), [false, true, true, false]);
});

test("lineKinds: four columns further in than what it is in, a fence line opens and closes nothing", () => {
  assert.deepEqual(kinds("```\nx\n\t```\n```\ny"), ["fenceOpen", "code", "code", "fenceClose", "text"]);
  assert.deepEqual(kinds("Text.\n    ```\nmore"), ["text", "text", "text"]);
  assert.deepEqual(kinds("- item\n\n\t```\n\tx\n\t```\n\ty"), ["item", "blank", "fenceOpen", "code", "fenceClose", "under"]);
  assert.deepEqual(kinds("- item\n  ```\n      ```\n  ```\n\n      ```\nend"), ["item", "fenceOpen", "code", "fenceClose", "blank", "code", "text"]);
  // Counted from the innermost item.
  assert.deepEqual(kinds("- a\n\t- b\n\t\t- c\n\t\t  ```\n\t\t  x\n\t\t  ```"), ["item", "nested", "nested", "fenceOpen", "code", "fenceClose"]);
  // Back in the outer item, the inner one is over.
  assert.deepEqual(kinds("- a\n  - b\n\n  text\n\n      ```\n  z"), ["item", "nested", "blank", "under", "blank", "code", "under"]);
});

test("lineKinds: text five columns or more from its marker is code in the item, whose text starts at one", () => {
  assert.deepEqual(kinds("-      code\n\n  in\n\n out"), ["item", "blank", "under", "blank", "text"]);
  assert.deepEqual(kinds("-    deep\n\n     in\n\n  out"), ["item", "blank", "under", "blank", "text"]);
});

test("lineKinds: a rule may have spaces between its marks, and starts no list", () => {
  assert.deepEqual(kinds("* * *\n\n  a\n- - -\n  _ _ _ \n**  *\n- * -\n\n  b"), ["break", "blank", "text", "break", "break", "break", "item", "blank", "under"]);
  assert.deepEqual(kinds("- item\n  - - -\n* *"), ["item", "nested", "item"]);
});

test("writingKinds: a first line of --- that nothing closes is a divider", () => {
  assert.deepEqual(writingKinds(["---", "a", "- b"]), ["break", "text", "item"]);
  assert.deepEqual(writingKinds(["---", "a: 1", "---", "- b"]), ["properties", "properties", "properties", "item"]);
});

test("itemEnd: the last line of the outermost item, past its closed fences and before an open one", () => {
  const end = (text: string, at: number) => itemEnd(text.split("\n"), kinds(text), at);
  assert.equal(end("- a\n  x", 1), 1);
  assert.equal(end("- a\n  x\n\n  y\n\n\nz", 1), 3);
  assert.equal(end("- a\n  x\n  - b\n    y\nlazy\n- c\n  z", 1), 4);
  assert.equal(end(" - a\n   x\n - b\n   y", 1), 1);
  assert.equal(end("- a\n  x\n  ```\n  c\n  ```\n  y", 1), 5);
  assert.equal(end("- a\n  x\n  ```\n  ```", 1), 3);
  assert.equal(end("- a\n  x\n  ```\n  c\n```\n\nz", 1), 1);
  assert.equal(end("- a\n  x\n  ```\n  c", 1), 1);
  assert.equal(end("- a\n  x\n```\nc\n```\nz", 1), 1);
  assert.equal(end("- a\n  x\n> q\n  y", 1), 1);
});

test("lineKinds: four columns in or more, a marker starts nothing", () => {
  // Continuing a paragraph, such a line is the paragraph's text.
  assert.deepEqual(kinds("Text.\n    > not a quote\n    # not a heading\n    ---\nmore"), ["text", "text", "text", "text", "text"]);
  // A tab is four columns, a space and a tab too.
  for (const marker of ["# x", "- x", "1. x", "> x", "---", "| x |"]) {
    assert.deepEqual(kinds(`Text.\n\t${marker}\nmore\n \t${marker}`), ["text", "text", "text", "text"], marker);
  }
});

test("isParagraphLine: only text and lazy lines", () => {
  const all = ["properties", "fenceOpen", "fenceClose", "code", "blank", "item", "itemFence", "under", "nested", "quote", "lazy", "heading", "break", "text"] as const;
  assert.deepEqual(all.filter(isParagraphLine), ["lazy", "text"]);
  assert.equal(isParagraphLine(undefined), false);
});

test("isCode: properties, fence lines and code, nothing else", () => {
  assert.deepEqual(lineKinds("---\na: 1\n---\n```\nx\n```\n\n    y\n- z\n> q\ntext".split("\n")).map(isCode), [true, true, true, true, true, true, false, true, false, false, false]);
});

test("lineKinds: a list item whose text is a code fence opens it (PAT-222)", () => {
  assert.deepEqual(kinds("1. ```bash\n   npm install\n   ```\n\nText"), ["itemFence", "code", "fenceClose", "blank", "text"]);
  assert.deepEqual(kinds("- ~~~\n  x\n  ~~~\n  in\n- b"), ["itemFence", "code", "fenceClose", "under", "item"]);
  // Also after a task's box, with any one character in it, but not after a tab, two boxes, or a second marker.
  for (const box of ["[ ]", "[x]", "[-]", "[/]"]) {
    assert.deepEqual(kinds(`- ${box} \`\`\`js\n  x\n  \`\`\`\n  in\n\nText`), ["itemFence", "code", "fenceClose", "under", "blank", "text"], box);
  }
  for (const start of ["-\t", "- []", "- [ab] ", "- [ ]", "- [ ]  ", "- [ ] [ ] ", "- - ", "- text "]) {
    assert.deepEqual(kinds(`${start}\`\`\`\n  in\n\nText`), ["item", "under", "blank", "text"], start);
  }
  assert.deepEqual(kinds("- a\n  1. ```\n     x\n     ```\n  in"), ["item", "fenceOpen", "code", "fenceClose", "under"]);
  // Inline code is no fence, on a marker's line or its own.
  assert.deepEqual(kinds("- ```npm i```\n  in\n\nText"), ["item", "under", "blank", "text"]);
  assert.deepEqual(kinds("```npm i```\nText"), ["text", "text"]);
  // However far from the marker, where the item's text then starts one column after it.
  assert.deepEqual(kinds("-      ```\n  x\n  ```\n\n  in"), ["itemFence", "code", "fenceClose", "blank", "under"]);
});

test("lineKinds: only a line's first marker counts", () => {
  assert.deepEqual(kinds("- - a\n\n  in\n\n    in\n\n      code\n\nText"), ["item", "blank", "under", "blank", "under", "blank", "code", "blank", "text"]);
});

test("lineKinds: a marker with no text starts an item only with a space after it", () => {
  assert.deepEqual(kinds("- \n  in\n\n1. \n   in"), ["item", "under", "blank", "item", "under"]);
  assert.deepEqual(kinds("Text\n-\n  more"), ["text", "text", "text"]);
});

test("lineKinds: a quoted line goes on with the quote above it at any indentation (PAT-222)", () => {
  assert.deepEqual(kinds("> q\n    > x\nlazy"), ["quote", "quote", "lazy"]);
  assert.deepEqual(kinds("> > q\n\t> x\n\t\t> y"), ["quote", "quote", "quote"]);
  assert.deepEqual(kinds("> q\nlazy\n    > x"), ["quote", "lazy", "quote"]);
  assert.deepEqual(kinds("> q\n    x\n    > y"), ["quote", "lazy", "quote"]);
  assert.deepEqual(kinds("> q\n\n    > x"), ["quote", "blank", "code"]);
  assert.deepEqual(kinds("Text\n    > x"), ["text", "text"]);
  // A quote that is not in the item ends the list, so what follows goes on with the quote.
  assert.deepEqual(kinds("- a\n> q\n  in"), ["item", "quote", "lazy"]);
  assert.deepEqual(kinds("- a\n > q\n  in"), ["item", "quote", "lazy"]);
});

test("fenceTracker: true for opening and closing fences only, open in between", () => {
  const fence = fenceTracker();
  assert.equal(fence.line("text"), false);
  assert.equal(fence.open, false);
  assert.equal(fence.line("```"), true);
  assert.equal(fence.open, true);
  assert.equal(fence.line("``` js"), false); // text after it: code, not a fence
  assert.equal(fence.line("~~~"), false); // another character: code
  assert.equal(fence.line("```  "), true);
  assert.equal(fence.open, false);
});
