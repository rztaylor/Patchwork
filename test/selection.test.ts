import test from "node:test";
import assert from "node:assert/strict";
import { lineKinds } from "../src/core/noteStructure.ts";
import * as core from "../src/core/selection.ts";
import { widenToCollages } from "../src/core/selection.ts";
import { readNote } from "./read-note.ts";

/** The selection as a note of its own, unless the test says what its lines are in their note. */
const own = (selection: string) => lineKinds(selection.split("\n"), 0);
const selectedEmbeds = (selection: string, kinds: Parameters<typeof core.selectedEmbeds>[1] = own(selection)) => core.selectedEmbeds(selection, kinds);
const placeCollage = (selection: string, block: string, used: Set<number>, kinds: Parameters<typeof core.selectedEmbeds>[1] = own(selection)) =>
  core.placeCollage(selection, block, used, kinds);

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
  assert.deepEqual(widenToCollages(readNote(lines), 2, 3), { from: 1, to: 4 });
  assert.deepEqual(widenToCollages(readNote(lines), 0, 2), { from: 0, to: 4 });
  assert.deepEqual(widenToCollages(readNote(["> [!note]", "> x"]), 1, 1), { from: 1, to: 1 });
});

test("the block goes where the first used image was, even when that is the first line", () => {
  assert.equal(placeCollage("![[a.jpg]]\ntext\n![[b.jpg]]", B, new Set([0, 1])), `${B}\n\ntext`);
});

const NOTE = "> [!note] Trip\n> ![[n.jpg]]";

test("a selection mixing another callout with a collage takes only the collage's images", () => {
  const sel = `${NOTE}\n\n> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]`;
  assert.deepEqual(selectedEmbeds(sel).map((e) => e.text), ["![[a.jpg]]", "![[b.jpg]]"]);
  assert.equal(placeCollage(sel, B, new Set([0, 1])), `${NOTE}\n\n${B}`);
});

test("a collage after another callout and plain images: the callout stays whole", () => {
  const sel = `${NOTE}\n![[p.jpg]]\n\n> [!collage]\n> ![[a.jpg]]`;
  assert.deepEqual(selectedEmbeds(sel).map((e) => e.text), ["![[p.jpg]]", "![[a.jpg]]"]);
  assert.equal(placeCollage(sel, B, new Set([0, 1])), `${NOTE}\n\n${B}`);
});

test("a partly used collage whose first image is kept: the block goes before the collage", () => {
  assert.equal(
    placeCollage("> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]", B, new Set([1])),
    `${B}\n\n> [!collage]\n> ![[a.jpg]]`,
  );
});

test("a partly used collage with images on one line keeps the unused ones on that line", () => {
  assert.equal(
    placeCollage("> [!collage]\n> ![[a.jpg]] ![[b.jpg]] ![[c.jpg]]", B, new Set([1])),
    `${B}\n\n> [!collage]\n> ![[a.jpg]] ![[c.jpg]]`,
  );
});

test("a collage none of whose images are used stays, header and all, when other images are used", () => {
  assert.equal(placeCollage("> [!collage]\n> ![[a.jpg]]\n![[p.jpg]]", B, new Set([1])), `> [!collage]\n> ![[a.jpg]]\n\n${B}`);
  assert.equal(placeCollage("> [!collage]\n![[p.jpg]]", B, new Set([0])), `> [!collage]\n\n${B}`);
});

test("a fully used collage with a blank quoted line loses the blank line and its header", () => {
  assert.equal(placeCollage("> [!collage]\n> ![[a.jpg]]\n> \n> ![[b.jpg]]", B, new Set([0, 1])), B);
});

test("a fully used collage that also holds text keeps its header and the text", () => {
  assert.equal(placeCollage("> [!collage]\n> ![[a.jpg]]\n> note", B, new Set([0])), `${B}\n\n> [!collage]\n> note`);
});

test("of two collages, one fully and one partly used, only the fully used one loses its header", () => {
  const two = "> [!collage]\n> ![[a.jpg]]\n\n> [!collage]\n> ![[b.jpg]]\n> ![[c.jpg]]";
  assert.equal(placeCollage(two, B, new Set([0, 1])), `${B}\n\n> [!collage]\n> ![[c.jpg]]`);
});

test("widening stops at the start and end of the note", () => {
  const lines = ["> [!collage]", "> ![[a.jpg]]", "> ![[b.jpg]]"];
  assert.deepEqual(widenToCollages(readNote(lines), 1, 1), { from: 0, to: 2 });
  assert.deepEqual(widenToCollages(readNote(lines), 0, 2), { from: 0, to: 2 });
});

test("images in a plain quote stay where they are (PAT-125)", () => {
  assert.deepEqual(selectedEmbeds("![[p.jpg]]\n> ![[q.jpg]]").map((e) => e.text), ["![[p.jpg]]"]);
  assert.deepEqual(selectedEmbeds("> ![[q.jpg]]\n> ![[r.jpg]]"), []);
  // A plain quote line right after a collage's lines is still in the collage's quote block.
  assert.deepEqual(selectedEmbeds("> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]").map((e) => e.text), ["![[a.jpg]]", "![[b.jpg]]"]);
});

test("a selection that starts inside a callout below its header never takes the callout's images (PAT-125)", () => {
  // The header ("> [!note]") is above the selection: its picture is not the selection's to take.
  assert.deepEqual(selectedEmbeds("> ![[n.jpg]]\n\n![[p.jpg]]").map((e) => e.text), ["![[p.jpg]]"]);
  assert.deepEqual(selectedEmbeds("> more of the note\n> ![[n.jpg]]"), []);
  // The first line of the selection is a quote line before any header: the next collage still counts.
  assert.deepEqual(selectedEmbeds("> ![[n.jpg]]\n\n> [!collage]\n> ![[a.jpg]]").map((e) => e.text), ["![[a.jpg]]"]);
  // After another callout, a collage in the selection counts again.
  assert.deepEqual(selectedEmbeds("> [!note]\n> ![[n.jpg]]\n\n> [!collage]\n> ![[a.jpg]]").map((e) => e.text), ["![[a.jpg]]"]);
});

test("a collage placed over a selection mixing a plain quote and a collage takes only the collage's images (PAT-125)", () => {
  const sel = "> A quote with ![[q.jpg]]\n> ![[r.jpg]]\n\n> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]";
  assert.deepEqual(selectedEmbeds(sel).map((e) => e.text), ["![[a.jpg]]", "![[b.jpg]]"]);
  const block = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]";
  assert.equal(placeCollage(sel, block, new Set([0, 1])), `> A quote with ![[q.jpg]]\n> ![[r.jpg]]\n\n${block}`);
});

test("with the kinds of its lines in the note, a selection skips code and removes the right pictures (PAT-222)", () => {
  const sel = "![[x.jpg]]\n![[a.jpg]]\n![[y.jpg]]\n![[b.jpg]]\n![[z.jpg]]";
  const kinds = ["code", "text", "code", "text", "properties"] as const;
  assert.deepEqual(selectedEmbeds(sel, kinds).map((e) => e.target), ["a.jpg", "b.jpg"]);
  assert.equal(placeCollage(sel, B, new Set([0, 1]), kinds), `![[x.jpg]]\n\n${B}\n\n![[y.jpg]]\n![[z.jpg]]`);
  assert.equal(placeCollage(sel, B, new Set([1]), kinds), `![[x.jpg]]\n![[a.jpg]]\n![[y.jpg]]\n\n${B}\n\n![[z.jpg]]`);
});

test("a code fence in a quote ends with the quote", () => {
  assert.deepEqual(selectedEmbeds("> [!collage]\n> ```\n> ![[x.jpg]]\n\n![[a.jpg]]").map((e) => e.target), ["a.jpg"]);
});

test("a collage left with only its title gives it to the new collage, or keeps it (PAT-271)", () => {
  const rome = "> [!collage-2a|pw:gap=4]+ Our week in Rome\n> ![[a.jpg]]\n> ![[b.jpg]]";
  const all = new Set([0, 1]);
  assert.equal(placeCollage(rome, "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]", all), "> [!collage] Our week in Rome\n> ![[a.jpg]]\n> ![[b.jpg]]");
  assert.equal(placeCollage(`Before\n\n${rome}\n\nAfter`, "> [!collage-2b|pw:gap=8]\n> ![[a.jpg]]", all), "Before\n\n> [!collage-2b|pw:gap=8] Our week in Rome\n> ![[a.jpg]]\n\nAfter");
  // Blank quoted lines are not worth keeping the old callout for.
  assert.equal(placeCollage("> [!collage] Rome\n> ![[a.jpg]]\n>\n> ![[b.jpg]]", "> [!collage]\n> ![[a.jpg]]", all), "> [!collage] Rome\n> ![[a.jpg]]");
  // A gallery has no title, and a new collage's own title stays: the old header is left with its title.
  assert.equal(placeCollage(rome, "![[a.jpg]]\n![[b.jpg]]", all), "![[a.jpg]]\n![[b.jpg]]\n\n> [!collage-2a|pw:gap=4]+ Our week in Rome");
  assert.equal(placeCollage(rome, "> [!collage] New\n> ![[a.jpg]]", all), "> [!collage] New\n> ![[a.jpg]]\n\n> [!collage-2a|pw:gap=4]+ Our week in Rome");
  // Two titles cannot both be the new collage's, and a picture in a title is not text to move.
  assert.equal(placeCollage("> [!collage] One\n> ![[a.jpg]]\n\n> [!collage] Two\n> ![[b.jpg]]", "> [!collage]\n> ![[a.jpg]]", all), "> [!collage]\n> ![[a.jpg]]\n\n> [!collage] One\n\n> [!collage] Two");
  assert.equal(placeCollage("> [!collage] ![[t.jpg]]\n> ![[a.jpg]]\n> ![[b.jpg]]", "> [!collage]\n> ![[a.jpg]]", all), "> [!collage]\n> ![[a.jpg]]\n\n> [!collage] ![[t.jpg]]");
  // A picture or other text left in the collage keeps it whole, title and all.
  assert.equal(placeCollage(rome, "> [!collage]\n> ![[a.jpg]]", new Set([0])), "> [!collage]\n> ![[a.jpg]]\n\n> [!collage-2a|pw:gap=4]+ Our week in Rome\n> ![[b.jpg]]");
  assert.equal(placeCollage(`${rome}\n> A note`, "> [!collage]\n> ![[a.jpg]]", all), "> [!collage]\n> ![[a.jpg]]\n\n> [!collage-2a|pw:gap=4]+ Our week in Rome\n> A note");
});
