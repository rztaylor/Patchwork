import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS } from "../src/core/settings.ts";
import {
  NOTE_KEYS, noteGalleryOverrides, noteGalleryOverridesFromLines, withNoteGallery,
} from "../src/core/noteSettings.ts";

test("the property names sit beside patchwork: false", () => {
  assert.deepEqual(NOTE_KEYS, { gap: "patchwork-gap", radius: "patchwork-radius", frame: "patchwork-frame", frameColor: "patchwork-frame-color", galleryCaptions: "patchwork-captions", rowHeight: "patchwork-row-height" });
});

test("noteGalleryOverrides reads the note's properties", () => {
  assert.deepEqual(noteGalleryOverrides({ "patchwork-gap": 2, "patchwork-radius": 10, "patchwork-frame": "thick", "patchwork-frame-color": "white", title: "x" }),
    { gap: 2, radius: 10, frame: "thick", frameColor: "white" });
  assert.deepEqual(noteGalleryOverrides({ "patchwork-gap": "8", "patchwork-frame": "Hairline" }), { gap: 8, frame: "hairline" });
});

test("noteGalleryOverrides clamps numbers and ignores bad values", () => {
  assert.deepEqual(noteGalleryOverrides({ "patchwork-gap": 99, "patchwork-radius": -3 }), { gap: 24, radius: 0 });
  assert.deepEqual(noteGalleryOverrides({ "patchwork-gap": "wide", "patchwork-radius": null, "patchwork-frame": "dashed", "patchwork-frame-color": 3 }), {});
  assert.deepEqual(noteGalleryOverrides({ "patchwork-gap": "" }), {});
  assert.deepEqual(noteGalleryOverrides(undefined), {});
  assert.deepEqual(noteGalleryOverrides(null), {});
  assert.deepEqual(noteGalleryOverrides("nope"), {});
});

test("images per row is not a note setting", () => {
  assert.deepEqual(noteGalleryOverrides({ "patchwork-max-per-row": 2, "patchwork-maxPerRow": 2 }), {});
});

test("noteGalleryOverridesFromLines reads the frontmatter of the note's text", () => {
  const lines = ["---", "tags: [trip]", "patchwork-gap: 2", "patchwork-frame: \"thick\"", "patchwork-frame-color: 'accent'", "---", "patchwork-radius: 9", "![[a.jpg]]"];
  assert.deepEqual(noteGalleryOverridesFromLines(lines), { gap: 2, frame: "thick", frameColor: "accent" });
  assert.deepEqual(noteGalleryOverridesFromLines(["patchwork-gap: 2", "![[a.jpg]]"]), {});
  assert.deepEqual(noteGalleryOverridesFromLines(["---", "patchwork-gap: 3  # tight", "---"]), { gap: 3 });
  assert.deepEqual(noteGalleryOverridesFromLines([]), {});
});

test("withNoteGallery lays the note's values over the plugin settings, gallery values only", () => {
  const s = { ...DEFAULT_SETTINGS, gap: 12, frame: "hairline" as const, collageGap: 4 };
  const out = withNoteGallery(s, { gap: 2, frameColor: "black" });
  assert.equal(out.gap, 2);
  assert.equal(out.radius, s.radius);
  assert.equal(out.frame, "hairline");
  assert.equal(out.frameColor, "black");
  assert.equal(out.collageGap, 4);
  assert.equal(out.maxPerRow, s.maxPerRow);
  assert.equal(withNoteGallery(s, {}), s);
});

test("a note's row height is read, clamped to 120 to 480 in steps of 20, and ignored when not a number", () => {
  assert.deepEqual(noteGalleryOverrides({ "patchwork-row-height": 300 }), { rowHeight: 300 });
  assert.deepEqual(noteGalleryOverrides({ "patchwork-row-height": "310" }), { rowHeight: 320 });
  assert.deepEqual(noteGalleryOverrides({ "patchwork-row-height": 50 }), { rowHeight: 120 });
  assert.deepEqual(noteGalleryOverrides({ "patchwork-row-height": 9000 }), { rowHeight: 480 });
  assert.deepEqual(noteGalleryOverrides({ "patchwork-row-height": "tall" }), {});
  assert.deepEqual(noteGalleryOverridesFromLines(["---", "patchwork-row-height: 180", "---"]), { rowHeight: 180 });
});
