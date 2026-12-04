import test from "node:test";
import assert from "node:assert/strict";
import { placeCollage, selectedEmbeds, widenToCollages } from "../src/core/selection.ts";

const B = "> [!collage]\n> ![[x.jpg]]\n> ![[y.jpg]]";

test("selectedEmbeds keeps captions and settings as written", () => {
  assert.deepEqual(selectedEmbeds("text\n![[a.jpg|Cap|pw:focus=1,2]]\n![[b.jpg]]").map((e) => e.text), ["![[a.jpg|Cap|pw:focus=1,2]]", "![[b.jpg]]"]);
});

test("selectedEmbeds ignores fenced code and other callouts", () => {
  assert.equal(selectedEmbeds("```\n![[a.jpg]]\n```\n> [!note]\n> ![[b.jpg]]").length, 0);
});

test("only used images are removed; prose and the rest stay", () => {
  assert.equal(
    placeCollage("Intro\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\nOutro", B, new Set([0, 1])),
    `Intro\n\n${B}\n\n![[c.jpg]]\nOutro`,
  );
});

test("a selection of just the used images becomes the block", () => {
  assert.equal(placeCollage("![[a.jpg]]\n![[b.jpg]]", B, new Set([0, 1])), B);
});

test("with nothing used, the block follows the selection", () => {
  assert.equal(placeCollage("Some prose", B, new Set()), `Some prose\n\n${B}`);
});

test("an unused image on a shared line stays", () => {
  assert.equal(placeCollage("![[a.jpg]] ![[b.jpg]]", B, new Set([0])), `${B}\n\n![[b.jpg]]`);
});

test("a fully used collage is replaced, header and all", () => {
  assert.equal(placeCollage("> [!collage-2a]\n> ![[a.jpg]]\n> ![[b.jpg]]", B, new Set([0, 1])), B);
});

test("a partly used collage keeps its header and remaining image", () => {
  assert.equal(
    placeCollage("> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]", B, new Set([0])),
    `${B}\n\n> [!collage]\n> ![[b.jpg]]`,
  );
});

test("every fully used collage loses its header", () => {
  const two = "> [!collage]\n> ![[a.jpg]]\n\n> [!collage]\n> ![[b.jpg]]";
  assert.equal(placeCollage(two, B, new Set([0, 1])), B);
});

test("a partly selected collage is taken whole", () => {
  const lines = ["text", "> [!collage]", "> ![[a.jpg]]", "> ![[b.jpg]]", "> ![[c.jpg]]", "after"];
  assert.deepEqual(widenToCollages(lines, 2, 3), { from: 1, to: 4 });
  assert.deepEqual(widenToCollages(lines, 0, 2), { from: 0, to: 4 });
  assert.deepEqual(widenToCollages(["> [!note]", "> x"], 1, 1), { from: 1, to: 1 });
});
