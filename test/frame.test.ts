import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, sanitizeSettings } from "../src/core/settings.ts";
import { frameValues, frameVariables } from "../src/core/frame.ts";
import {
  clearCollageOverrides, formatCollageMetadata, headerOverrides, parseCollageMetadata, setCollageChoice,
} from "../src/core/overrides.ts";

test("frames are off by default, for galleries and collages", () => {
  assert.equal(DEFAULT_SETTINGS.frame, "none");
  assert.equal(DEFAULT_SETTINGS.frameColor, "auto");
  assert.equal(DEFAULT_SETTINGS.collageFrame, "none");
  assert.equal(DEFAULT_SETTINGS.collageFrameColor, "auto");
});

test("saved frame settings are kept when valid and fall back when not", () => {
  const s = sanitizeSettings({ frame: "thick", frameColor: "white", collageFrame: "hairline", collageFrameColor: "accent" });
  assert.equal(s.frame, "thick");
  assert.equal(s.frameColor, "white");
  assert.equal(s.collageFrame, "hairline");
  assert.equal(s.collageFrameColor, "accent");
  const bad = sanitizeSettings({ frame: "dotted", frameColor: "#ff0000", collageFrame: 3, collageFrameColor: null });
  assert.equal(bad.frame, "none");
  assert.equal(bad.frameColor, "auto");
  assert.equal(bad.collageFrame, "none");
  assert.equal(bad.collageFrameColor, "auto");
});

test("frameValues: widths for each style and a theme colour variable for each preset", () => {
  assert.deepEqual(frameValues("none", "auto"), { width: "0px", edge: "0px", color: "var(--pthwk-frame-auto)" });
  assert.deepEqual(frameValues("hairline", "grey"), { width: "1px", edge: "0px", color: "var(--pthwk-frame-grey)" });
  assert.deepEqual(frameValues("thick", "white"), { width: "4px", edge: "1px", color: "var(--pthwk-frame-white)" });
});

test("frameVariables gives gallery and collage variables from the settings", () => {
  const v = frameVariables({ ...DEFAULT_SETTINGS, frame: "hairline", frameColor: "black", collageFrame: "thick", collageFrameColor: "accent" });
  assert.equal(v["--pthwk-frame-width"], "1px");
  assert.equal(v["--pthwk-frame-color"], "var(--pthwk-frame-black)");
  assert.equal(v["--pthwk-collage-frame-width"], "4px");
  assert.equal(v["--pthwk-collage-frame-edge"], "1px");
  assert.equal(v["--pthwk-collage-frame-color"], "var(--pthwk-frame-accent)");
});

test("collage headers carry pw:frame and pw:frame-color; junk values are ignored", () => {
  assert.deepEqual(parseCollageMetadata("pw:gap=2 pw:frame=thick pw:frame-color=white"), { gap: 2, frame: "thick", frameColor: "white" });
  assert.deepEqual(parseCollageMetadata("frame=hairline,frame-color=grey"), { frame: "hairline", frameColor: "grey" });
  assert.deepEqual(parseCollageMetadata("pw:frame=dashed pw:frame-color=#fff pw:frame pw:frame-color="), {});
  const o = { gap: 3, frame: "none" as const, frameColor: "black" as const };
  assert.equal(formatCollageMetadata(o), "pw:gap=3 pw:frame=none pw:frame-color=black");
  assert.deepEqual(parseCollageMetadata(formatCollageMetadata(o)), o);
});

test("setCollageChoice sets and clears frame overrides, keeping the rest of the header", () => {
  const h = "> [!collage-3d|pw:gap=2]- Suzhou";
  const framed = setCollageChoice(h, "frame", "thick");
  assert.equal(framed, "> [!collage-3d|pw:gap=2 pw:frame=thick]- Suzhou");
  const coloured = setCollageChoice(framed, "frameColor", "white");
  assert.equal(coloured, "> [!collage-3d|pw:gap=2 pw:frame=thick pw:frame-color=white]- Suzhou");
  assert.equal(setCollageChoice(coloured, "frame", null), "> [!collage-3d|pw:gap=2 pw:frame-color=white]- Suzhou");
  // A value outside the list is refused rather than written.
  assert.equal(setCollageChoice(h, "frame", "dashed" as never), h);
  assert.equal(setCollageChoice("> [!note] Not a collage", "frame", "thick"), "> [!note] Not a collage");
  assert.deepEqual(headerOverrides(coloured), { gap: 2, frame: "thick", frameColor: "white" });
});

test("Use plugin defaults clears frame overrides too, keeping a locked shape", () => {
  assert.equal(clearCollageOverrides("> [!collage|pw:frame=thick pw:frame-color=white pw:aspect=1.5]"), "> [!collage|pw:aspect=1.5]");
});
