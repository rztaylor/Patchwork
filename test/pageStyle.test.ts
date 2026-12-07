import test from "node:test";
import assert from "node:assert/strict";
import { pageClasses, pageVariables } from "../src/core/pageStyle.ts";
import { captionVariables } from "../src/core/caption.ts";
import { frameVariables } from "../src/core/frame.ts";
import { DEFAULT_SETTINGS, sanitizeSettings } from "../src/core/settings.ts";

test("pageVariables lists the collage, height, caption and frame variables", () => {
  const vars = pageVariables(DEFAULT_SETTINGS);
  for (const name of [...Object.keys(captionVariables(DEFAULT_SETTINGS)), ...Object.keys(frameVariables(DEFAULT_SETTINGS))]) {
    assert.ok(name in vars, name);
  }
  assert.equal(vars["--patchwork-collage-gap"], `${DEFAULT_SETTINGS.collageGap}px`);
  assert.equal(vars["--patchwork-max-height"], `${DEFAULT_SETTINGS.maxHeight}px`);
});

test("pageVariables and pageClasses name the same keys whatever the settings, so removal finds them all", () => {
  const other = sanitizeSettings({
    ...DEFAULT_SETTINGS, captionFont: "custom", captionFontCustom: "Georgia", captionBackground: "pill",
    collageFrame: "thick", collageFrameColor: "accent", limitHeight: !DEFAULT_SETTINGS.limitHeight, collageGap: 20,
  });
  assert.deepEqual(Object.keys(pageVariables(other)).sort(), Object.keys(pageVariables(DEFAULT_SETTINGS)).sort());
  assert.deepEqual(Object.keys(pageClasses(other)), Object.keys(pageClasses(DEFAULT_SETTINGS)));
  assert.notEqual(pageClasses(other)["patchwork-limit-height"], pageClasses(DEFAULT_SETTINGS)["patchwork-limit-height"]);
});
