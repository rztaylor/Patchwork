import test from "node:test";
import assert from "node:assert/strict";
import { captionBox, captionVariables, fontFamilyList, hexToRgba } from "../src/core/caption.ts";
import { DEFAULT_SETTINGS } from "../src/core/settings.ts";

test("a wide picture: the caption spans the picture and sits on its bottom edge", () => {
  // 1000x800 screen, a 1000x500 picture centred vertically: 150px of space above and below.
  assert.deepEqual(captionBox({ w: 1000, h: 500 }, { w: 1000, h: 800 }), { left: 0, width: 1000, bottom: 150, maxHeight: 500, inset: 60 });
});

test("a tall picture: the caption is as wide as the picture and at the bottom of the screen", () => {
  assert.deepEqual(captionBox({ w: 400, h: 800 }, { w: 1000, h: 800 }), { left: 300, width: 400, bottom: 0, maxHeight: 800, inset: 0 });
});

test("before the picture has a size the caption spans the bottom of the screen", () => {
  assert.deepEqual(captionBox({ w: 0, h: 0 }, { w: 1000, h: 800 }), { left: 0, width: 1000, bottom: 0, maxHeight: 800, inset: 60 });
});

test("a picture larger than the screen is clipped to the screen", () => {
  assert.deepEqual(captionBox({ w: 1200, h: 900 }, { w: 1000, h: 800 }), { left: 0, width: 1000, bottom: 0, maxHeight: 800, inset: 60 });
});

test("hex colours become rgba with the given opacity in percent", () => {
  assert.equal(hexToRgba("#000000", 55), "rgba(0, 0, 0, 0.55)");
  assert.equal(hexToRgba("#ff8000", 100), "rgba(255, 128, 0, 1)");
  assert.equal(hexToRgba("#ffffff", 0), "rgba(255, 255, 255, 0)");
});

test("default caption variables keep today's look: interface font, white text, shadow, no background", () => {
  const v = captionVariables(DEFAULT_SETTINGS);
  assert.equal(v["--patchwork-caption-font"], "var(--font-interface)");
  assert.equal(v["--patchwork-caption-scale"], "1");
  assert.equal(v["--patchwork-caption-color"], "#ffffff");
  assert.notEqual(v["--patchwork-caption-shadow"], "none");
  assert.equal(v["--patchwork-caption-pill-bg"], "transparent");
  assert.equal(v["--patchwork-caption-band-bg"], "transparent");
});

test("a pill puts the background behind the text only; a band behind the full width", () => {
  const pill = captionVariables({ ...DEFAULT_SETTINGS, captionBackground: "pill", captionBgColor: "#102030", captionBgOpacity: 40 });
  assert.equal(pill["--patchwork-caption-pill-bg"], "rgba(16, 32, 48, 0.4)");
  assert.equal(pill["--patchwork-caption-band-bg"], "transparent");
  assert.equal(pill["--patchwork-caption-shadow"], "none");
  const band = captionVariables({ ...DEFAULT_SETTINGS, captionBackground: "band" });
  assert.equal(band["--patchwork-caption-pill-bg"], "transparent");
  assert.match(band["--patchwork-caption-band-bg"], /^rgba\(0, 0, 0, /);
});

test("typed font names are quoted; generic families stay bare; empty parts are dropped", () => {
  assert.equal(fontFamilyList("Source Serif 4"), "\"Source Serif 4\"");
  assert.equal(fontFamilyList("'Source Serif 4', Georgia, Serif"), "\"Source Serif 4\", \"Georgia\", serif");
  assert.equal(fontFamilyList(" , ,"), "");
});

test("font choices map to the theme's fonts; a custom font falls back to the interface font", () => {
  assert.equal(captionVariables({ ...DEFAULT_SETTINGS, captionFont: "text" })["--patchwork-caption-font"], "var(--font-text)");
  assert.equal(captionVariables({ ...DEFAULT_SETTINGS, captionFont: "monospace" })["--patchwork-caption-font"], "var(--font-monospace)");
  assert.equal(
    captionVariables({ ...DEFAULT_SETTINGS, captionFont: "custom", captionFontCustom: "Georgia" })["--patchwork-caption-font"],
    "\"Georgia\", var(--font-interface)",
  );
  assert.equal(captionVariables({ ...DEFAULT_SETTINGS, captionFont: "custom", captionFontCustom: "" })["--patchwork-caption-font"], "var(--font-interface)");
});
