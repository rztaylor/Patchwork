import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collageInputs, collageKey, type CollagePicture } from "../src/core/collageInputs.ts";
import { DEFAULT_SETTINGS, galleryRowSettings, type PatchworkSettings } from "../src/core/settings.ts";
import { parseTemplateList } from "../src/core/templates.ts";

const { templates } = parseTemplateList(JSON.parse(readFileSync(new URL("../src/templates/default.json", import.meta.url), "utf8")));

const pictures = (n: number): CollagePicture[] => Array.from({ length: n }, (_, i) => ({ aspect: i % 2 ? 1.5 : 0.75, name: `p${i}.jpg` }));
const inputs = (n: number, settings: Partial<PatchworkSettings> = {}, inEditor = true, own = {}) =>
  collageInputs({ templateId: null, own, pictures: pictures(n), inEditor }, templates, { ...DEFAULT_SETTINGS, ...settings });
const key = (...a: Parameters<typeof inputs>) => collageKey(inputs(...a));

test("a collage with pictures past its template's last cell is drawn from the gallery settings too", () => {
  const eleven = inputs(11, { gap: 3, radius: 5 });
  assert.equal(eleven.geometry.template?.count, 9);
  assert.deepEqual(eleven.extras, galleryRowSettings({ ...DEFAULT_SETTINGS, gap: 3, radius: 5 }));
  for (const change of [{ gap: 20 }, { radius: 0 }, { rowHeight: 120 }, { maxPerRow: 2 }, { frame: "thick" }, { frameColor: "white" }, { galleryCaptions: "under" }] as Partial<PatchworkSettings>[]) {
    assert.notEqual(key(11, change), key(11), JSON.stringify(change));
  }
});

test("a collage whose pictures all fit its template is not redrawn by a gallery setting", () => {
  assert.equal(inputs(9).extras, null);
  assert.equal(inputs(2).extras, null);
  assert.equal(key(9, { gap: 20, radius: 0, rowHeight: 120, frame: "thick" }), key(9));
  // one more than fits: the tenth picture is drawn as a gallery
  assert.notEqual(inputs(10).extras, null);
});

test("a collage with too few pictures for any template has no extras and no layout", () => {
  const one = inputs(1);
  assert.equal(one.geometry.template, null);
  assert.equal(one.extras, null);
});

test("the collage height, its own or the plugin's, changes the key", () => {
  assert.notEqual(key(4, { collageHeight: 1.3 }), key(4));
  assert.notEqual(key(4, {}, true, { height: 1.3 }), key(4));
  // its own height wins: the plugin's then makes no difference to the shape drawn
  assert.equal(inputs(4, { collageHeight: 0.7 }, true, { height: 1.3 }).geometry.shape, inputs(4, {}, true, { height: 1.3 }).geometry.shape);
});

test("captions: the collage's own setting wins over the plugin's", () => {
  assert.equal(inputs(3).captions, "lightbox");
  assert.equal(inputs(3, { collageCaptions: "overlay" }).captions, "overlay");
  assert.equal(inputs(3, { collageCaptions: "overlay" }, true, { captions: "lightbox" }).captions, "lightbox");
  assert.notEqual(key(3, { collageCaptions: "overlay" }), key(3));
});

test("pictures open the lightbox from the keyboard only outside the editor, with the lightbox on", () => {
  assert.equal(inputs(3, {}, false).openable, true);
  assert.equal(inputs(3, { lightbox: false }, false).openable, false);
  assert.equal(inputs(3, {}, true).openable, false);
  // in the editor the lightbox setting changes nothing that is drawn
  assert.equal(key(3, { lightbox: false }, true), key(3, {}, true));
  assert.notEqual(key(3, { lightbox: false }, false), key(3, {}, false));
});

test("what was read from the page is kept, and a change to any of it changes the key", () => {
  const got = collageInputs({ templateId: "3a", own: { gap: 2 }, pictures: pictures(3), inEditor: true }, templates, DEFAULT_SETTINGS);
  assert.equal(got.templateId, "3a");
  assert.deepEqual(got.own, { gap: 2 });
  assert.deepEqual(got.pictures, pictures(3));
  assert.equal(got.inEditor, true);
  const base = collageKey(got);
  const withPictures = (p: CollagePicture[]) => collageKey(collageInputs({ templateId: "3a", own: { gap: 2 }, pictures: p, inEditor: true }, templates, DEFAULT_SETTINGS));
  assert.equal(withPictures(pictures(3)), base);
  assert.notEqual(withPictures(pictures(3).map((p, i) => (i ? p : { ...p, focus: { x: 10, y: 20 } }))), base);
  assert.notEqual(withPictures(pictures(3).map((p, i) => (i ? p : { ...p, caption: "A caption" }))), base);
  assert.notEqual(withPictures(pictures(3).map((p, i) => (i ? p : { ...p, aspect: NaN }))), base);
  assert.notEqual(collageKey(collageInputs({ templateId: "3a", own: { gap: 2 }, pictures: pictures(3), inEditor: true }, [], DEFAULT_SETTINGS)), base);
  // settings no part of a collage is drawn from leave the key alone
  assert.equal(collageKey(collageInputs({ templateId: "3a", own: { gap: 2 }, pictures: pictures(3), inEditor: true }, templates, { ...DEFAULT_SETTINGS, sameLine: false, floatWidth: 30, collageGap: 2 })), base);
});
