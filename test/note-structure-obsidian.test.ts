// Short notes with lists and code fences: what we call each line, beside what Obsidian makes of it.
// Recorded in Obsidian 1.16.2; where its two views disagree about what is code, we follow Live Preview.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isCode, lineKinds } from "../src/core/noteStructure.ts";
import type { LineKind } from "../src/core/noteStructure.ts";

/**
 * How Live Preview marks the line: `code` as part of a code block, `mono` as indented code or as inline code
 * left open (it marks both alike), `text` as neither. `-`: an empty line, where nothing shows.
 */
type Live = "code" | "mono" | "text" | "-";

/** A line, our kind, Live Preview's marking and, only where it is not what we say, what Reading view shows it as. */
type Row = [line: string, kind: LineKind, live: Live, readingViewDiffers?: "code" | "text"];

const NOTES: Record<string, Row[]> = {
  "a numbered step that starts with code": [
    ["1. ```bash", "itemFence", "code"],
    ["   w1", "code", "code"],
    ["   ```", "fenceClose", "code"],
    ["", "blank", "-"],
    ["w2", "text", "text"],
  ],
  "a task that starts with code": [
    ["- [ ] ```bash", "itemFence", "code"],
    ["  w1", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["", "blank", "-"],
    ["w2", "text", "text"],
  ],
  "any character in the box": [
    ["- [x] ```", "itemFence", "code"],
    ["  w1", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["1. [-] ~~~", "itemFence", "code"],
    ["   w2", "code", "code"],
    ["   ~~~", "fenceClose", "code"],
    ["w3", "text", "text"],
  ],
  "the item's own text starts after the marker, not the box": [
    ["- [ ] w1", "item", "text"],
    ["  ```", "fenceOpen", "code"],
    ["  w2", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["  w3", "under", "text"],
    ["", "blank", "-"],
    ["  w4", "under", "text"],
  ],
  "code aligned with the text after the box is not closed": [
    ["- [ ] ```", "itemFence", "code"],
    ["      w1", "code", "code"],
    ["      ```", "code", "code"],
    ["w2", "code", "code"],
  ],
  "two spaces after the box, or no box": [
    ["- [ ]  ```", "item", "mono"],
    ["  w1", "under", "mono", "code"],
  ],
  "a tab after the marker": [
    ["-\t```", "item", "mono"],
    ["\tw1", "under", "mono", "code"],
  ],
  "text before the fence": [
    ["- Run: ```bash", "item", "mono"],
    ["  w1", "under", "mono"],
    ["  ```", "fenceOpen", "code"],
    ["w2", "code", "code"],
  ],
  "text before the fence, closed as inline code": [
    ["- Run ```w1```", "item", "mono"],
    ["  w2", "under", "text"],
  ],
  "own-line fence closed by an unindented line": [
    ["1. ```bash", "itemFence", "code"],
    ["w1", "code", "code"],
    ["```", "fenceClose", "code"],
    ["", "blank", "-"],
    ["w2", "text", "text", "code"],
  ],
  "own-line fence closed less far in than the text": [
    ["1. ```bash", "itemFence", "code"],
    ["   w1", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["w2", "text", "text", "code"],
  ],
  "own-line fence of an indented item, closed left of its marker": [
    ["  - ```", "itemFence", "code"],
    ["    w1", "code", "code"],
    ["```", "code", "code"],
    ["w2", "code", "code"],
  ],
  "own-line fence of a nested item, closed as its marker": [
    ["- w1", "item", "text"],
    ["  - ```", "fenceOpen", "code"],
    ["    w2", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["  w3", "under", "text", "code"],
  ],
  "own-line fence of a nested item, closed four columns a level in": [
    ["- w1", "item", "text"],
    ["\t- ```", "fenceOpen", "code"],
    ["\t\tw2", "code", "code"],
    ["\t\t```", "fenceClose", "code"],
    ["\tw3", "under", "text"],
  ],
  "own-line fence, closed more than four columns in": [
    ["100. ```", "itemFence", "code"],
    ["     w1", "code", "code"],
    ["     ```", "code", "code"],
    ["w2", "code", "code", "text"],
  ],
  "own-line fence never closed": [
    ["- ```", "itemFence", "code"],
    ["  w1", "code", "code"],
    ["", "code", "-"],
    ["w2", "code", "code", "text"],
  ],
  "the next item starts before the fence is closed": [
    ["- ```", "itemFence", "code"],
    ["  w1", "code", "code"],
    ["- ```", "code", "code"],
    ["  w2", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["  w3", "under", "text"],
  ],
  "two markers": [
    ["- - ```", "item", "mono"],
    ["    w1", "under", "mono", "code"],
    ["    ```", "fenceOpen", "code"],
    ["", "code", "-"],
    ["w2", "code", "code", "text"],
  ],
  "two markers, never closed": [
    ["- - ```", "item", "mono"],
    ["    w1", "under", "mono", "code"],
    ["", "blank", "-"],
    ["w2", "text", "text"],
  ],
  "a quote in the item": [
    ["- > ```", "item", "mono"],
    ["  > w1", "nested", "mono", "code"],
    ["  > ```", "nested", "mono"],
    ["  w2", "under", "text"],
  ],
  "code in an item": [
    ["- w1", "item", "text"],
    ["  ```", "fenceOpen", "code"],
    ["  w2", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["  w3", "under", "text"],
    ["- w4", "item", "text"],
  ],
  "code in an item, after a blank line": [
    ["- w1", "item", "text"],
    ["", "blank", "-"],
    ["  ```", "fenceOpen", "code"],
    ["  w2", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["", "blank", "-"],
    ["w3", "text", "text"],
  ],
  "code in an item, tabs": [
    ["- w1", "item", "text"],
    ["\t```", "fenceOpen", "code"],
    ["\tw2", "code", "code"],
    ["\t```", "fenceClose", "code"],
    ["\tw3", "under", "text"],
  ],
  "code in an item, closed by an unindented line": [
    ["- w1", "item", "text"],
    ["  ```", "fenceOpen", "code"],
    ["  w2", "code", "code"],
    ["```", "code", "code"],
    ["w3", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["w4", "text", "text"],
  ],
  "code in a nested item, closed as the outer one": [
    ["- w1", "item", "text"],
    ["  - w2", "nested", "text"],
    ["    ```", "fenceOpen", "code"],
    ["    w3", "code", "code"],
    ["  ```", "code", "code"],
    ["  w4", "code", "code"],
  ],
  "code in an item, never closed": [
    ["- w1", "item", "text"],
    ["  ```", "fenceOpen", "code"],
    ["  w2", "code", "code"],
    ["", "code", "-"],
    ["w3", "code", "code", "text"],
  ],
  "code in an item, the text of it unindented": [
    ["- w1", "item", "text"],
    ["  ```", "fenceOpen", "code"],
    ["w2", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["  w3", "under", "text"],
  ],
  "code in an item, the other character between": [
    ["- w1", "item", "text"],
    ["  ```", "fenceOpen", "code"],
    ["  w2", "code", "code"],
    ["~~~", "code", "code"],
    ["w3", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["w4", "text", "text", "code"],
  ],
  "an unindented fence ends the list": [
    ["- w1", "item", "text"],
    ["```", "fenceOpen", "code"],
    ["w2", "code", "code"],
    ["```", "fenceClose", "code"],
    ["  w3", "text", "text"],
  ],
  "a fence less far in than the item's text": [
    ["1. w1", "item", "text"],
    ["  ```", "fenceOpen", "code"],
    ["  w2", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["w3", "text", "text"],
  ],
  "a fence closed further in than it opened": [
    ["```", "fenceOpen", "code"],
    ["w1", "code", "code"],
    ["  ```", "code", "code"],
    ["w2", "code", "code", "text"],
    ["```", "fenceClose", "code"],
    ["w3", "text", "text", "code"],
  ],
  "a fence closed less far in than it opened": [
    ["  ```", "fenceOpen", "code"],
    ["  w1", "code", "code"],
    ["```", "code", "code"],
    ["w2", "code", "code", "text"],
  ],
  "longer closing fence, spaces after it": [
    ["```", "fenceOpen", "code"],
    ["w1", "code", "code"],
    ["````  ", "fenceClose", "code"],
    ["w2", "text", "text"],
  ],
  "inline code at the start of a line": [
    ["```w1```", "text", "mono"],
    ["w2", "text", "text"],
    ["- ```w3```", "item", "mono"],
    ["  w4", "under", "text"],
  ],
  "a fence line that continues a paragraph": [
    ["w1", "text", "text"],
    ["    ```", "text", "mono"],
    ["    w2", "text", "mono"],
    ["w3", "text", "mono"],
  ],
  "a fence line in indented code": [
    ["w1", "text", "text"],
    ["", "blank", "-"],
    ["    ```", "code", "mono"],
    ["    w2", "code", "mono"],
    ["w3", "text", "text"],
  ],
  "a fence deep in an item": [
    ["- w1", "item", "text"],
    ["", "blank", "-"],
    ["      ```", "code", "mono"],
    ["      w2", "code", "mono"],
    ["  w3", "under", "text"],
  ],
  "indented code in an item": [
    ["- w1", "item", "text"],
    ["", "blank", "-"],
    ["      w2", "code", "mono"],
    ["", "blank", "-"],
    ["  w3", "under", "text"],
  ],
  "indented under a nested item": [
    ["- w1", "item", "text"],
    ["    - w2", "nested", "text"],
    ["", "blank", "-"],
    ["        w3", "under", "text"],
  ],
  "siblings indented by a space": [
    [" - w1", "item", "text"],
    ["   w2", "under", "text"],
    [" - w3", "item", "text"],
  ],
  "an unindented line, then a deeper one after a blank line": [
    ["- w1", "item", "text"],
    ["w2", "lazy", "text"],
    ["", "blank", "-"],
    ["    w3", "code", "mono", "text"],
  ],
  "an unindented line, then an indented one": [
    ["- w1", "item", "text"],
    ["w2", "lazy", "text"],
    ["  w3", "lazy", "text"],
  ],
  "a quote outside the item ends the list": [
    ["- w1", "item", "text"],
    ["> w2", "quote", "text"],
    ["  w3", "lazy", "text"],
  ],
  "a deeply indented quote line below a quote": [
    ["> w1", "quote", "text"],
    ["    > w2", "quote", "text"],
    ["w3", "lazy", "text"],
  ],
  "a deeply indented line below a quote": [
    ["> w1", "quote", "text"],
    ["    w2", "lazy", "text", "code"],
    ["w3", "lazy", "text"],
  ],
  "a deeply indented line below a rule": [
    ["* * *", "break", "text"],
    ["    w1", "text", "text", "code"],
    ["w2", "text", "text"],
  ],
  "a deeply indented line below a table": [
    ["| w1 |", "break", "text"],
    ["|---|", "break", "text"],
    ["    w2", "text", "text", "code"],
  ],
  "a deeply indented line below a heading": [
    ["# w1", "heading", "text"],
    ["    w2", "code", "mono"],
  ],
  "a deeply indented line below code": [
    ["```", "fenceOpen", "code"],
    ["w1", "code", "code"],
    ["```", "fenceClose", "code"],
    ["    w2", "code", "mono"],
  ],
  "tab-indented markers continue a paragraph": [
    ["w1", "text", "text"],
    ["\t- w2", "text", "text"],
    ["\t# w3", "text", "text"],
    ["\t> w4", "text", "text"],
  ],
  "spaced rules are no items": [
    ["- - -", "break", "text"],
    ["", "blank", "-"],
    ["  w1", "text", "text"],
    ["* * *", "break", "text"],
    ["_ _ _", "break", "text"],
  ],
  "a marker with no text": [
    ["-", "text", "text"],
    ["  w1", "text", "text"],
    ["w2", "text", "text"],
  ],
  "an empty item": [
    ["- ", "item", "text"],
    ["  w1", "under", "text"],
  ],
  "a row with a fence on a marker's line below": [
    ["| w1 |", "break", "text"],
    ["|---|", "break", "text"],
    ["- ```a|b", "itemFence", "code"],
    ["  w2", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["w3", "text", "text"],
  ],
  "a two-digit step, closed as its text": [
    ["10. ```", "itemFence", "code"],
    ["    w1", "code", "code"],
    ["    ```", "fenceClose", "code"],
    ["w2", "text", "text"],
  ],
  "own-line fence of a nested item, closed by an unindented line": [
    ["- w1", "item", "text"],
    ["  - ```", "fenceOpen", "code"],
    ["    w2", "code", "code"],
    ["```", "code", "code"],
    ["w3", "code", "code"],
  ],
  "own-line fence right below a paragraph": [
    ["w1", "text", "text"],
    ["- ```", "itemFence", "code"],
    ["  w2", "code", "code"],
    ["  ```", "fenceClose", "code"],
    ["w3", "text", "text"],
  ],
  "own-line fence after a longer number, below a paragraph": [
    ["w1", "text", "text"],
    ["2. ```", "itemFence", "code"],
    ["   w2", "code", "code", "text"],
    ["   ```", "fenceClose", "code"],
    ["w3", "text", "text", "code"],
  ],
  "a marker with a fence in indented code": [
    ["w1", "text", "text"],
    ["", "blank", "-"],
    ["    - ```", "code", "mono"],
    ["      w2", "code", "mono"],
    ["", "blank", "-"],
    ["w3", "text", "text"],
  ],
  "a task box in a nested item": [
    ["- w1", "item", "text"],
    ["  - [x] ```", "fenceOpen", "code"],
    ["    w2", "code", "code"],
    ["    ```", "fenceClose", "code"],
    ["  w3", "under", "text"],
  ],
  "a task box after two markers": [
    ["- - [ ] ```", "item", "mono"],
    ["    w1", "under", "mono", "code"],
    ["", "blank", "-"],
    ["w2", "text", "text"],
  ],
  "a heading in an item": [
    ["- # w1", "item", "text"],
    ["  w2", "under", "text"],
    ["w3", "lazy", "text"],
  ],
  "two markers, the outer item's text": [
    ["- - w1", "item", "text"],
    ["", "blank", "-"],
    ["  w2", "under", "text"],
    ["", "blank", "-"],
    ["w3", "text", "text"],
  ],
  "a longer number sets the text further in": [
    ["10. w1", "item", "text"],
    ["", "blank", "-"],
    ["  w2", "text", "text"],
    ["", "blank", "-"],
    ["    w3", "code", "mono"],
  ],
  "pictures straight below an item": [
    ["- w1", "item", "text"],
    ["w2", "lazy", "text"],
    ["w3", "lazy", "text"],
  ],
};

for (const [name, rows] of Object.entries(NOTES)) {
  test(`lineKinds as Obsidian reads it: ${name}`, () => {
    assert.deepEqual(lineKinds(rows.map(([line]) => line)), rows.map(([, kind]) => kind));
    // The record itself: a line is code for us exactly where Live Preview has a code block.
    for (const [line, kind, live] of rows) {
      if (live === "code" || live === "text") assert.equal(isCode(kind), live === "code", line);
    }
  });
}
