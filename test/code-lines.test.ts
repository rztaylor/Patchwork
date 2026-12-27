// Which lines are code or properties, so Patchwork never reads them as one of its blocks (PAT-158).
import { test } from "node:test";
import assert from "node:assert/strict";
import { isCode, lineKinds } from "../src/core/noteStructure.ts";

const codeLines = (lines: string[]) => lineKinds(lines).map(isCode);
import { blank } from "../src/core/noteLines.ts";

test("codeLines: indented code at the very start of the body", () => {
  assert.deepEqual(codeLines(["    code"]), [true]);
});

test("codeLines: a line of spaces counts as blank before indented code", () => {
  assert.deepEqual(codeLines(["text", "   ", "    code"]), [false, false, true]);
});

test("codeLines: a fence and its lines are code, and an indented line straight after it is code too", () => {
  assert.deepEqual(codeLines(["```", "a", "```", "    x"]), [true, true, true, true]);
});

test("codeLines: after a fence and a blank line, an indented line is code", () => {
  assert.deepEqual(codeLines(["- item", "```", "```", "", "    x"]), [false, true, true, false, true]);
});

test("codeLines: a slightly indented paragraph line is not a list, so indented code may follow it", () => {
  assert.deepEqual(codeLines(["text", "  two", "", "    x"]), [false, false, false, true]);
});

test("blank: a line of spaces is blank; a missing line is not", () => {
  assert.equal(blank("   "), true);
  assert.equal(blank(""), true);
  assert.equal(blank("x"), false);
  assert.equal(blank(undefined), false);
});
