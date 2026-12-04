import test from "node:test";
import assert from "node:assert/strict";
import { appendEmbed, removeEmbed } from "../src/core/edit.ts";
import { buildGalleryBlock, convertDraft, draftKind, EMPTY_COLLAGE, EMPTY_GALLERY } from "../src/core/draft.ts";
import { padBlock } from "../src/core/collage.ts";
import { findImageRuns } from "../src/core/params.ts";
import { placeCollage } from "../src/core/selection.ts";

const block = buildGalleryBlock(["![[a.jpg]]", "![[b.jpg|Hi]]"]);

test("a gallery block is one embed per line", () => {
  assert.equal(block, "![[a.jpg]]\n![[b.jpg|Hi]]");
  assert.equal(buildGalleryBlock(["[[a.jpg]]"]), "![[a.jpg]]");
});

test("pw:solo is dropped, as it would keep the image out of the new gallery", () => {
  assert.equal(buildGalleryBlock(["![[a.jpg|pw:solo|Hi]]", "![x|pw:solo](b.jpg)"]), "![[a.jpg|Hi]]\n![x](b.jpg)");
});

test("a gallery draft is built up from nothing and taken down again", () => {
  const one = appendEmbed(EMPTY_GALLERY, "![[a.jpg]]");
  assert.equal(one, "![[a.jpg]]");
  assert.equal(appendEmbed(one, "![[b.jpg]]"), "![[a.jpg]]\n![[b.jpg]]");
  assert.equal(removeEmbed(one, 0), EMPTY_GALLERY);
});

test("a draft converts both ways, with or without images", () => {
  assert.equal(draftKind(EMPTY_GALLERY), "gallery");
  assert.equal(draftKind(EMPTY_COLLAGE), "collage");
  assert.equal(convertDraft(EMPTY_GALLERY), EMPTY_COLLAGE);
  assert.equal(convertDraft(EMPTY_COLLAGE), EMPTY_GALLERY);
  const collage = convertDraft(block);
  assert.equal(collage, "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg|Hi]]");
  assert.equal(convertDraft(collage), block);
});

test("padded against images, quotes and paragraphs, the block stays its own gallery", () => {
  for (const sameLine of [false, true]) {
    for (const neighbour of ["![[x.jpg]]", "> quote", "Some text", "- item"]) {
      const note = [neighbour, padBlock(block, "", "", neighbour, neighbour), neighbour].join("\n").split("\n");
      assert.deepEqual(note, [neighbour, "", "![[a.jpg]]", "![[b.jpg|Hi]]", "", neighbour]);
      assert.deepEqual(findImageRuns(note, sameLine).map((r) => r.embeds.length), [2]);
    }
  }
  assert.equal(padBlock(block, "before", "after"), `\n\n${block}\n\n`);
});

test("selected images move into the gallery and unused ones stay apart from it", () => {
  assert.equal(placeCollage("![[x.jpg]]\n![[a.jpg]]\n![[b.jpg|Hi]]", block, new Set([1, 2])), `![[x.jpg]]\n\n${block}`);
});
