import test from "node:test";
import assert from "node:assert/strict";
import {
  clearCollageOverrides, effectiveCollage, formatCollageMetadata, headerOverrides, parseCollageMetadata, setCollageOverride, setHeaderAspect,
} from "../src/core/overrides.ts";
import { fitTemplateToCount, setTemplateId, withTemplateId, collageToGallery, pinLayout, splitCollage } from "../src/core/edit.ts";
import { readBlockLines } from "../src/core/block.ts";

test("parseCollageMetadata reads gap, radius and fit tokens (with or without the pw: prefix)", () => {
  assert.deepEqual(parseCollageMetadata("pw:gap=2 pw:radius=12 pw:height=1.2"), { gap: 2, radius: 12, height: 1.2 });
  assert.deepEqual(parseCollageMetadata("gap=0,radius=8,height=0.8"), { gap: 0, radius: 8, height: 0.8 });
  assert.deepEqual(parseCollageMetadata("pw:fit pw:nofit pw:fit=false"), {});
});

test("parseCollageMetadata clamps to the settings ranges and ignores junk", () => {
  assert.deepEqual(parseCollageMetadata("pw:gap=999 pw:radius=-4"), { gap: 24, radius: 0 });
  assert.deepEqual(parseCollageMetadata("pw:gap=abc themeword pw:radius="), {});
  assert.deepEqual(parseCollageMetadata(""), {});
});

test("formatCollageMetadata and parse round-trip", () => {
  const o = { gap: 3, radius: 10, height: 0.9 };
  assert.equal(formatCollageMetadata(o), "pw:gap=3 pw:radius=10 pw:height=0.9");
  assert.deepEqual(parseCollageMetadata(formatCollageMetadata(o)), o);
  assert.equal(formatCollageMetadata({}), "");
});

test("headerOverrides reads the metadata of a header line", () => {
  assert.deepEqual(headerOverrides("> [!collage-3d|pw:gap=2 pw:height=1.1]- My trip"), { gap: 2, height: 1.1 });
  assert.deepEqual(headerOverrides("> [!collage]"), {});
  assert.deepEqual(headerOverrides("> [!collage|]"), {});
});

test("setCollageOverride adds, changes and clears one override, keeping type, fold marker and title", () => {
  assert.equal(setCollageOverride("> [!collage-3d]", "gap", 2), "> [!collage-3d|pw:gap=2]");
  assert.equal(setCollageOverride("> [!collage-3d|pw:gap=2]", "radius", 12), "> [!collage-3d|pw:gap=2 pw:radius=12]");
  assert.equal(setCollageOverride("> [!collage-3d|pw:gap=2 pw:radius=12]", "gap", 5), "> [!collage-3d|pw:gap=5 pw:radius=12]");
  assert.equal(setCollageOverride("> [!collage-3d|pw:gap=2]", "gap", null), "> [!collage-3d]");
  assert.equal(setCollageOverride("> [!collage]- My trip", "height", 1.2), "> [!collage|pw:height=1.2]- My trip");
  assert.equal(setCollageOverride("> [!collage|pw:height=1.2]", "height", 0.9), "> [!collage|pw:height=0.9]");
  assert.equal(setCollageOverride("> [!note]", "gap", 2), "> [!note]");
});

test("effectiveCollage: own value, else the default", () => {
  const d = { gap: 4, radius: 6, height: 1 };
  assert.deepEqual(effectiveCollage(d, {}), d);
  assert.deepEqual(effectiveCollage(d, { gap: 0, height: 1.3 }), { gap: 0, radius: 6, height: 1.3 });
  assert.deepEqual(effectiveCollage(d, { radius: 0 }), { gap: 4, radius: 0, height: 1 });
});

test("the existing header editors keep the metadata", () => {
  assert.equal(setTemplateId("> [!collage-3d|pw:gap=2]- Title", "4a"), "> [!collage-4a|pw:gap=2]- Title");
  assert.equal(withTemplateId("> [!collage-3d|pw:gap=2]\n> ![[a]]", null), "> [!collage|pw:gap=2]\n> ![[a]]");
  const three = "> [!collage-3d|pw:radius=0]\n> ![[a]]\n> ![[b]]";
  assert.equal(fitTemplateToCount(three, (id) => ({ "3d": 3 } as Record<string, number>)[id]).split("\n")[0], "> [!collage|pw:radius=0]");
  assert.equal(collageToGallery("> [!collage|pw:gap=2]\n> ![[a.jpg]]\n> ![[b.jpg]]"), "![[a.jpg]]\n![[b.jpg]]");
});

test("a block with metadata in its header is still found as a collage", () => {
  const lines = ["text", "> [!collage-3d|pw:gap=2]", "> ![[a.jpg]]", "> ![[b.jpg]]"];
  assert.deepEqual(readBlockLines(lines, 2), { kind: "collage", startLine: 1, endLine: 3, templateId: "3d" });
});

test("clearCollageOverrides returns a collage to the plugin defaults, keeping type, fold marker and title", () => {
  assert.equal(clearCollageOverrides("> [!collage-3d|pw:gap=2 pw:radius=12 pw:fit]- My trip"), "> [!collage-3d]- My trip");
  assert.equal(clearCollageOverrides("> [!collage]"), "> [!collage]");
  assert.equal(clearCollageOverrides("> [!note|x]"), "> [!note|x]");
});

test("height is clamped to 0.5 to 1.5 and rounded to 0.1", () => {
  assert.deepEqual(parseCollageMetadata("pw:height=2.5"), { height: 1.5 });
  assert.deepEqual(parseCollageMetadata("pw:height=1.8"), { height: 1.5 }); // older notes allowed up to 2
  assert.deepEqual(parseCollageMetadata("pw:height=0.1"), { height: 0.5 });
  assert.deepEqual(parseCollageMetadata("pw:height=1.34"), { height: 1.3 });
});

test("pinLayout locks an Auto collage's template and shape, keeping its settings", () => {
  const text = "> [!collage|pw:gap=2]\n> ![[a.jpg]]\n> ![[b.jpg]]";
  const pinned = pinLayout(text, "2a", 1.23456);
  assert.equal(pinned.split("\n")[0], "> [!collage-2a|pw:gap=2 pw:aspect=1.235]");
  assert.equal(headerOverrides(pinned.split("\n")[0]).aspect, 1.235);
  assert.equal(pinLayout(pinned, "2b", 2), pinned);
});

test("choosing a layout, changing the count or splitting drops the kept shape", () => {
  const pinned = "> [!collage-2a|pw:gap=2 pw:aspect=1.2]\n> ![[a.jpg]]\n> ![[b.jpg]]";
  assert.equal(withTemplateId(pinned, null).split("\n")[0], "> [!collage|pw:gap=2]");
  assert.equal(fitTemplateToCount(pinned + "\n> ![[c.jpg]]", () => 2).split("\n")[0], "> [!collage|pw:gap=2]");
  assert.doesNotMatch(splitCollage(pinned, [1, 1])!, /aspect/);
});

test("parseCollageMetadata reads choice keys and values in any case, written in lower case", () => {
  assert.deepEqual(parseCollageMetadata("pw:frame=Thick"), { frame: "thick" });
  assert.deepEqual(parseCollageMetadata("pw:Captions=Overlay"), { captions: "overlay" });
  assert.deepEqual(parseCollageMetadata("PW:FRAME-COLOR=White"), { frameColor: "white" });
  assert.deepEqual(parseCollageMetadata("pw:frame=Dashed pw:captions=under"), {}); // not in the lists
});

test("parseCollageMetadata keeps only a positive, finite aspect", () => {
  assert.deepEqual(parseCollageMetadata("pw:aspect=1.5"), { aspect: 1.5 });
  assert.deepEqual(parseCollageMetadata("pw:aspect=0"), {});
  assert.deepEqual(parseCollageMetadata("pw:aspect=-1"), {});
  assert.deepEqual(parseCollageMetadata("pw:aspect=Infinity"), {});
  assert.deepEqual(parseCollageMetadata("pw:aspect=wide pw:aspect"), {});
});

test("overrides on a line that is not a collage header: none read, the line left unchanged", () => {
  for (const line of ["> [!note|pw:gap=2] Title", "pw:gap=2", ""]) {
    assert.deepEqual(headerOverrides(line), {});
    assert.equal(setCollageOverride(line, "gap", 4), line);
    assert.equal(setHeaderAspect(line, 1.5), line);
    assert.equal(clearCollageOverrides(line), line);
  }
});

test("setHeaderAspect sets, replaces and clears the shape; clearing none leaves the line as written", () => {
  assert.equal(setHeaderAspect("> [!collage-2a]", 1.5), "> [!collage-2a|pw:aspect=1.5]");
  assert.equal(setHeaderAspect("> [!collage-2a|pw:aspect=1.5]", 2), "> [!collage-2a|pw:aspect=2]");
  assert.equal(setHeaderAspect("> [!collage-2a|pw:gap=2 pw:aspect=1.5]", null), "> [!collage-2a|pw:gap=2]");
  // Nothing to clear: the header is not rewritten (a token the plugin does not know stays).
  assert.equal(setHeaderAspect("> [!collage-2a|pw:gap=2 theme]", null), "> [!collage-2a|pw:gap=2 theme]");
});

test("reverting a collage's settings keeps its locked shape", () => {
  assert.equal(clearCollageOverrides("> [!collage-2a|pw:gap=2 pw:aspect=1.2]"), "> [!collage-2a|pw:aspect=1.2]");
});
