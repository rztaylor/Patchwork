// The names that mark a control so focus can be found again after a redraw. The settings are taken from their
// tables, so a new one is tried here too (a collage's needs a line below, or this does not compile).
import test from "node:test";
import assert from "node:assert/strict";
import { focusKey, focusKeySetting } from "../src/core/focusKey.ts";
import { NOTE_GALLERY_KEYS } from "../src/core/noteSettings.ts";
import type { ChoiceKey, OverrideKey } from "../src/core/overrides.ts";

const COLLAGE: Record<OverrideKey | ChoiceKey, true> = { gap: true, radius: true, height: true, frame: true, frameColor: true, captions: true };
/** The Picture dialog's rows (`picturePanel.ts`) and the popover's "Reset to plugin defaults". */
const OTHERS = ["align", "width", "shape", "captions", "revert"];
const SETTINGS = [...new Set([...Object.keys(COLLAGE), ...NOTE_GALLERY_KEYS, ...OTHERS])];

test("every control's name leads back to its setting: the slider, a choice and the reset arrow", () => {
  assert.ok(SETTINGS.includes("frameColor") && SETTINGS.includes("rowHeight") && SETTINGS.includes("galleryCaptions"));
  for (const setting of SETTINGS) {
    // A choice may be empty (the picture's own shape) or have a colon in it (16:9).
    for (const part of [undefined, "white", "reset", "", "16:9"]) {
      assert.equal(focusKeySetting(focusKey(setting, part)), setting, `${setting} ${part}`);
    }
  }
});

test("an empty part is what a setting's choices begin with, and no other setting's", () => {
  for (const setting of SETTINGS) {
    const begin = focusKey(setting, "");
    for (const other of SETTINGS) {
      assert.equal(focusKey(other, "white").startsWith(begin), other === setting, `${begin} ${other}`);
    }
    assert.equal(focusKey(setting).startsWith(begin), false, setting);
  }
});

test("each control of a setting has a name of its own", () => {
  assert.equal(focusKey("gap"), "gap");
  assert.equal(focusKey("frameColor", "white"), "frameColor:white");
  assert.equal(focusKey("shape", ""), "shape:");
  assert.equal(focusKey("shape", "16:9"), "shape:16:9");
});
