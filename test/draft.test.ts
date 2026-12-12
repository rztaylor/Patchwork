import test from "node:test";
import assert from "node:assert/strict";
import { appendEmbed, removeEmbed, replaceEmbed, swapEmbeds } from "../src/core/edit.ts";
import { fitTemplateToCount, withTemplateId } from "../src/core/layoutEdit.ts";
import { setCaptionOnEmbed, setParamOnEmbed } from "../src/core/embedEdit.ts";
import { EMPTY_COLLAGE, newHistory, pendingTarget, record, redo, resolvePending, undo, usedSources } from "../src/core/draft.ts";
import { findEmbedSpans } from "../src/core/params.ts";

test("a draft block is built up from zero images with the text helpers, and taken down again", () => {
  assert.deepEqual(findEmbedSpans(EMPTY_COLLAGE), []);
  const one = appendEmbed(EMPTY_COLLAGE, "![[a.jpg]]");
  assert.equal(one, "> [!collage]\n> ![[a.jpg]]");
  const two = appendEmbed(one, "![[b.jpg]]");
  assert.equal(two, "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]");
  assert.equal(removeEmbed(removeEmbed(two, 1), 0), EMPTY_COLLAGE);
});

test("the text helpers cope with zero and one image", () => {
  const one = appendEmbed(EMPTY_COLLAGE, "![[a.jpg]]");
  const count = () => 2;
  assert.equal(fitTemplateToCount(EMPTY_COLLAGE, count), EMPTY_COLLAGE);
  assert.equal(fitTemplateToCount("> [!collage-2a]\n> ![[a.jpg]]", count), one);
  assert.equal(replaceEmbed(one, 0, "![[b.jpg]]"), "> [!collage]\n> ![[b.jpg]]");
  assert.equal(replaceEmbed(EMPTY_COLLAGE, 0, "![[b.jpg]]"), EMPTY_COLLAGE);
  assert.equal(swapEmbeds(one, 0, 1), one);
  assert.equal(setCaptionOnEmbed(one, 0, "Hi"), "> [!collage]\n> ![[a.jpg|Hi]]");
  assert.equal(setParamOnEmbed(one, 0, "focus", "10,20"), "> [!collage]\n> ![[a.jpg|pw:focus=10,20]]");
  assert.equal(withTemplateId(EMPTY_COLLAGE, null), EMPTY_COLLAGE);
});

test("draft history: undo and redo walk the draft's own changes", () => {
  let h = newHistory("a");
  assert.equal(undo(h).present, "a"); // nothing before the starting text
  h = record(record(h, "b"), "c");
  h = undo(h);
  assert.equal(h.present, "b");
  h = undo(h);
  assert.equal(h.present, "a");
  h = redo(redo(h));
  assert.equal(h.present, "c");
  assert.equal(redo(h).present, "c");
});

test("draft history: a new change drops the redo steps, and no change adds no step", () => {
  let h = undo(record(newHistory("a"), "b"));
  assert.equal(record(h, "a"), h);
  h = record(h, "c");
  assert.equal(redo(h).present, "c");
  assert.equal(undo(h).present, "a");
});

test("pending targets are image links that cannot be confused with each other", () => {
  const a = pendingTarget(1, "Pasted image 1.png");
  assert.notEqual(a, pendingTarget(2, "Pasted image 1.png"));
  assert.equal(findEmbedSpans(`![[${a}]]`)[0].embed.target, a);
});

test("resolvePending puts the saved link in, keeping caption and settings", () => {
  const p = pendingTarget(1, "x.jpg");
  const q = pendingTarget(2, "y.png");
  const text = `> [!collage]\n> ![[${p}|Hello|pw:focus=1,2]]\n> ![[keep.jpg]]\n> ![[${q}]]`;
  const links = new Map([[p, "![[x 1.jpg]]"], [q, "![y.png](img/y.png)"]]);
  assert.equal(resolvePending(text, links), "> [!collage]\n> ![[x 1.jpg|Hello|pw:focus=1,2]]\n> ![[keep.jpg]]\n> ![y.png](img/y.png)");
  assert.equal(
    resolvePending(`![[${p}|Hello]]`, new Map([[p, "![x.jpg](img/x.jpg)"]])),
    "![Hello](img/x.jpg)",
  );
});

test("usedSources: which selected images are in the draft", () => {
  const src = (key: string, text: string) => ({ key, text });
  const sources = [src("a", "![[a.jpg]]"), src("b", "![[b.jpg|Cap]]"), src("a", "![[a.jpg|Two]]")];
  assert.deepEqual([...usedSources(sources, sources)].sort(), [0, 1, 2]);
  // An edited caption still counts, and only as many copies as the draft holds leave the note.
  assert.deepEqual([...usedSources(sources, [src("b", "![[b.jpg|New]]")])], [1]);
  assert.deepEqual([...usedSources(sources, [src("a", "![[a.jpg|Two]]")])], [2]);
  assert.deepEqual([...usedSources(sources, [src("z", "![[z.jpg]]")])], []);
});
