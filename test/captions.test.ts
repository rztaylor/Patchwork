// Captions shown in the note (overlaid on pictures, or under gallery pictures): PAT-75 spike, PAT-71.
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, sanitizeSettings } from "../src/core/settings.ts";
import { noteGalleryOverrides, noteGalleryOverridesFromLines } from "../src/core/noteSettings.ts";
import { clearCollageOverrides, headerOverrides, parseCollageMetadata, setCollageChoice } from "../src/core/overrides.ts";
import { captionBands, layoutGalleryRows } from "../src/core/rows.ts";
import { captionVariables } from "../src/core/caption.ts";
import { parseAlt } from "../src/core/params.ts";

test("caption settings default to lightbox only, so existing notes look unchanged", () => {
  assert.equal(DEFAULT_SETTINGS.galleryCaptions, "lightbox");
  assert.equal(DEFAULT_SETTINGS.collageCaptions, "lightbox");
  const old = sanitizeSettings({ gap: 3 });
  assert.equal(old.galleryCaptions, "lightbox");
  assert.equal(old.collageCaptions, "lightbox");
  assert.equal(old.noteCaptionSize, DEFAULT_SETTINGS.noteCaptionSize);
  // Note captions scale Obsidian's small interface text and the lightbox caption its medium text, so at
  // equal multipliers a caption in the note is still the smaller of the two.
  assert.ok(DEFAULT_SETTINGS.noteCaptionSize <= DEFAULT_SETTINGS.captionSize);
});

test("caption settings: valid values kept, bad ones fall back; collages have no 'under'", () => {
  const s = sanitizeSettings({ galleryCaptions: "under", collageCaptions: "overlay", noteCaptionSize: 0.9 });
  assert.equal(s.galleryCaptions, "under");
  assert.equal(s.collageCaptions, "overlay");
  assert.equal(s.noteCaptionSize, 0.9);
  const bad = sanitizeSettings({ galleryCaptions: "sideways", collageCaptions: "under", noteCaptionSize: 9 });
  assert.equal(bad.galleryCaptions, "lightbox");
  assert.equal(bad.collageCaptions, "lightbox");
  assert.equal(DEFAULT_SETTINGS.singleCaptions, "under");
  assert.equal(sanitizeSettings({ singleCaptions: "overlay" }).singleCaptions, "overlay");
  assert.equal(sanitizeSettings({ singleCaptions: "lightbox" }).singleCaptions, "under");
  assert.equal(bad.noteCaptionSize, 1.2);
});

test("a note can choose its galleries' captions with patchwork-captions", () => {
  assert.deepEqual(noteGalleryOverrides({ "patchwork-captions": "under" }), { galleryCaptions: "under" });
  assert.deepEqual(noteGalleryOverrides({ "patchwork-captions": "Overlay" }), { galleryCaptions: "overlay" });
  assert.deepEqual(noteGalleryOverrides({ "patchwork-captions": "beside" }), {});
  assert.deepEqual(noteGalleryOverridesFromLines(["---", "patchwork-captions: overlay", "---"]), { galleryCaptions: "overlay" });
});

test("collage header: pw:captions=overlay|lightbox parsed, written and cleared; unknown values ignored", () => {
  assert.deepEqual(parseCollageMetadata("pw:captions=overlay pw:gap=2"), { captions: "overlay", gap: 2 });
  assert.deepEqual(parseCollageMetadata("pw:captions=lightbox"), { captions: "lightbox" });
  assert.deepEqual(parseCollageMetadata("pw:captions=under"), {});
  const line = "> [!collage-3d|pw:gap=2]";
  const set = setCollageChoice(line, "captions", "overlay");
  assert.equal(set, "> [!collage-3d|pw:gap=2 pw:captions=overlay]");
  assert.deepEqual(headerOverrides(set), { gap: 2, captions: "overlay" });
  assert.equal(setCollageChoice(set, "captions", null), line);
  assert.equal(clearCollageOverrides(set), "> [!collage-3d]");
});

test("only real caption text is shown: parameters and bare widths never, a pw:caption number is", () => {
  assert.equal(parseAlt("Lunch in Havana|pw:focus=30,20").caption, "Lunch in Havana");
  assert.equal(parseAlt("300").caption, undefined);
  assert.equal(parseAlt("pw:solo|pw:crop=1:1").caption, undefined);
  assert.equal(parseAlt("pw:caption=2024").caption, "2024");
  assert.equal(parseAlt("  ").caption, undefined);
});

test("captionBands: a row gets a caption band when any of its pictures has a caption", () => {
  const rows = layoutGalleryRows([1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5], { width: 1200, gap: 6, maxPerRow: 4, rowHeight: 240 });
  assert.deepEqual(rows.map((r) => r.indices.length), [4, 3]);
  const has = (i: number) => i === 5; // only one picture in the second row
  assert.deepEqual(captionBands(rows, has), [false, true]);
  assert.deepEqual(captionBands(rows, () => false), [false, false]);
});

test("rows with a caption band still fill the width edge to edge", () => {
  const rows = layoutGalleryRows([1.5, 0.67, 2.4, 1, 1.3], { width: 900, gap: 6, maxPerRow: 4, rowHeight: 240 });
  for (const r of rows) {
    const w = r.widths.reduce((a, b) => a + b, 0) + 6 * (r.widths.length - 1);
    assert.ok(Math.abs(w - 900) < 1e-6);
  }
});

test("captionVariables carries the in-note caption size", () => {
  assert.equal(captionVariables({ ...DEFAULT_SETTINGS, noteCaptionSize: 0.9 })["--patchwork-note-caption-scale"], "0.9");
});

test("noteCaption: Obsidian's file-name alt text is not a caption", async () => {
  const { noteCaption } = await import("../src/core/caption.ts");
  assert.equal(noteCaption("china-tiananmen.jpg"), undefined);
  assert.equal(noteCaption("folder/a photo.JPEG"), undefined);
  assert.equal(noteCaption("Tiananmen Square|pw:focus=50,50"), "Tiananmen Square");
  assert.equal(noteCaption("pw:caption=2024"), "2024");
  assert.equal(noteCaption("300"), undefined);
  assert.equal(noteCaption(null), undefined);
});

test("withChoice sets and clears a collage's captions on its header line only", async () => {
  const { withChoice } = await import("../src/core/layoutEdit.ts");
  const text = "> [!collage-3d|pw:gap=2]\n> ![[a.jpg|pw:captions=overlay]]\n> ![[b.jpg]]";
  const set = withChoice(text, "captions", "overlay");
  assert.equal(set, "> [!collage-3d|pw:gap=2 pw:captions=overlay]\n> ![[a.jpg|pw:captions=overlay]]\n> ![[b.jpg]]");
  assert.equal(withChoice(set, "captions", null), text);
  assert.equal(withChoice("> [!collage]", "captions", "lightbox"), "> [!collage|pw:captions=lightbox]");
});

test("shownCaption: a caption read from parameters is shown unless it is only a file name", async () => {
  const { shownCaption } = await import("../src/core/caption.ts");
  assert.equal(shownCaption("Lunch in Havana"), "Lunch in Havana");
  assert.equal(shownCaption("2024"), "2024");
  assert.equal(shownCaption("cuba-car.jpg"), undefined);
  assert.equal(shownCaption(undefined), undefined);
  assert.equal(shownCaption(""), undefined);
});

test("the name Obsidian gives a picture whose link has an ending is not a caption (PAT-256)", async () => {
  const { noteCaption, shownCaption } = await import("../src/core/caption.ts");
  const { pictureName } = await import("../src/core/keyboard.ts");
  // Its alt text for ![[images/a b.jpg#invert]], ![[a.jpg#One#Two]] and ![[a.jpg#invert|300]].
  for (const alt of ["images/a b.jpg > invert", "a.jpg > One > Two", "a.jpg#invert"]) {
    assert.equal(noteCaption(alt), undefined, alt);
    assert.equal(shownCaption(alt), undefined, alt);
  }
  assert.equal(pictureName("images/a b.jpg > invert", "images/a b.jpg#invert"), "a b.jpg");
  for (const caption of ["Peru > Huacachina", "Day 1 > invert", "Trip #1 > a.jpg"]) assert.equal(noteCaption(caption), caption);
});
