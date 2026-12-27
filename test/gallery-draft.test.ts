import test from "node:test";
import assert from "node:assert/strict";
import { appendEmbed, removeEmbed } from "../src/core/edit.ts";
import { buildGalleryBlock, canInsertDraft, convertDraft, draftBlock, draftHint, draftKind, draftNoun, EMPTY_COLLAGE, EMPTY_GALLERY } from "../src/core/draft.ts";
import { padBlock } from "../src/core/collage.ts";
import { findImageRuns } from "../src/core/galleryRuns.ts";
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
  assert.equal(placeCollage("![[x.jpg]]\n![[a.jpg]]\n![[b.jpg|Hi]]", block, new Set([1, 2]), ["text", "text", "text"]), `![[x.jpg]]\n\n${block}`);
});

// What a draft goes in as (PAT-202): `on` is galleries drawn, `images` is a draft opened by Insert images.
const ON = { galleries: true, images: false };
const OFF = { galleries: false, images: true };

test("a gallery draft can be inserted with one image, a collage draft with two", () => {
  assert.deepEqual([0, 1, 2, 9].map((n) => canInsertDraft("gallery", n)), [false, true, true, true]);
  assert.deepEqual([0, 1, 2, 9].map((n) => canInsertDraft("collage", n)), [false, false, true, true]);
});

test("a draft is named for what Insert will write", () => {
  // One image is an image whichever command opened the draft; two or more are a gallery.
  for (const images of [true, false]) {
    assert.equal(draftNoun("gallery", 1, { galleries: true, images }), "image");
    assert.equal(draftNoun("gallery", 2, { galleries: true, images }), "gallery");
  }
  // Empty, it goes by the command that opened it.
  assert.equal(draftNoun("gallery", 0, ON), "gallery");
  assert.equal(draftNoun("gallery", 0, { galleries: true, images: true }), "images");
  // With galleries turned off, several images do not become one.
  assert.deepEqual([0, 1, 2].map((n) => draftNoun("gallery", n, OFF)), ["images", "image", "images"]);
  for (const n of [0, 1, 2]) assert.equal(draftNoun("collage", n, OFF), "collage");
});

test("the draft's hint says what Insert will write, or what it still needs", () => {
  assert.equal(draftHint("gallery", 0, true), "Add an image. Two or more make a gallery.");
  assert.equal(draftHint("gallery", 1, true), "This goes in as a single image. Add another to make a gallery. A collage needs at least 2 images.");
  assert.equal(draftHint("gallery", 2, true), "These go in as one gallery.");
  assert.equal(draftHint("gallery", 0, false), "Add one or more images.");
  assert.equal(draftHint("gallery", 1, false), "This goes in as a single image. A collage needs at least 2 images.");
  assert.equal(draftHint("gallery", 2, false), "These go in as separate images, because galleries are turned off in settings.");
  assert.equal(draftHint("collage", 0, true), "Add at least 2 images to make a collage.");
  assert.equal(draftHint("collage", 1, true), "Add one more image to insert the collage.");
  assert.equal(draftHint("collage", 2, true), null);
});

test("what a finished draft writes: a gallery with one image per line, a collage as it is (PAT-225)", () => {
  assert.equal(draftBlock("![[a.jpg|Hi]] ![[b.jpg]]\n\n![[c.jpg|pw:solo]]"), "![[a.jpg|Hi]]\n![[b.jpg]]\n![[c.jpg]]");
  assert.equal(draftBlock(block), block);
  const collage = "> [!collage-2a|pw:gap=2]- Trip\n> ![[a.jpg|Hi]]\n> ![[b.jpg]]";
  assert.equal(draftBlock(collage), collage);
});
