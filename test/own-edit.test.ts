import test from "node:test";
import assert from "node:assert/strict";
import { isTyping, OWN_EDIT, PICTURE_DROP } from "../src/core/textChange.ts";

test("Patchwork's own edits are not typing, so a gallery the cursor is in does not swallow them (PAT-204)", () => {
  assert.equal(isTyping(OWN_EDIT), false);
});

test("typing, pasting and deleting in a drawn gallery are typing", () => {
  for (const event of ["input", "input.type", "input.type.compose", "input.paste", "input.drop", "delete", "delete.backward"]) assert.equal(isTyping(event), true, event);
});

test("moves, undo, selection and unnamed changes are not typing", () => {
  for (const event of [PICTURE_DROP, "undo", "select", "inputs", "deleted", "", undefined]) assert.equal(isTyping(event), false, String(event));
});
