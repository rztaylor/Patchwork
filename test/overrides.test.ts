import test from "node:test";
import assert from "node:assert/strict";
import {
  clearCollageOverrides, formatCollageMetadata, headerOverrides, parseCollageMetadata, setCollageChoice, setCollageOverride, setHeaderAspect,
} from "../src/core/overrides.ts";
import { fitLayoutShape, fitTemplateToCount, setTemplateId, withTemplateId, pinLayout } from "../src/core/layoutEdit.ts";
import { collageToGallery, splitCollage } from "../src/core/convert.ts";
import { readBlockLines } from "../src/core/block.ts";
import { readNote } from "./read-note.ts";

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


test("the existing header editors keep the metadata", () => {
  assert.equal(setTemplateId("> [!collage-3d|pw:gap=2]- Title", "4a"), "> [!collage-4a|pw:gap=2]- Title");
  assert.equal(withTemplateId("> [!collage-3d|pw:gap=2]\n> ![[a]]", null), "> [!collage|pw:gap=2]\n> ![[a]]");
  const three = "> [!collage-3d|pw:radius=0]\n> ![[a]]\n> ![[b]]";
  assert.equal(fitTemplateToCount(three, (id) => ({ "3d": 3 } as Record<string, number>)[id]).split("\n")[0], "> [!collage|pw:radius=0]");
  assert.equal(collageToGallery("> [!collage|pw:gap=2]\n> ![[a.jpg]]\n> ![[b.jpg]]"), "![[a.jpg]]\n![[b.jpg]]");
});

test("a block with metadata in its header is still found as a collage", () => {
  const lines = ["text", "> [!collage-3d|pw:gap=2]", "> ![[a.jpg]]", "> ![[b.jpg]]"];
  assert.deepEqual(readBlockLines(readNote(lines), 2), { kind: "collage", startLine: 1, endLine: 3, templateId: "3d" });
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

test("setting one override leaves every other word after the bar as written, in order", () => {
  const line = "> [!collage-3a|wide pw:gap=4 pw:future=1]+ T";
  assert.equal(setCollageOverride(line, "radius", 8), "> [!collage-3a|wide pw:gap=4 pw:future=1 pw:radius=8]+ T");
  assert.equal(setCollageOverride(line, "gap", 6), "> [!collage-3a|wide pw:gap=6 pw:future=1]+ T");
  assert.equal(setCollageOverride(line, "gap", null), "> [!collage-3a|wide pw:future=1]+ T");
  assert.equal(setCollageChoice(line, "frame", "thick"), "> [!collage-3a|wide pw:gap=4 pw:future=1 pw:frame=thick]+ T");
  assert.equal(setCollageChoice("> [!collage|pw:Frame-Color=White wide]", "frameColor", "black"), "> [!collage|pw:frame-color=black wide]");
  assert.equal(setCollageChoice("> [!collage|pw:captions=overlay wide]", "captions", null), "> [!collage|wide]");
  assert.equal(setHeaderAspect(line, 1.23456), "> [!collage-3a|wide pw:gap=4 pw:future=1 pw:aspect=1.235]+ T");
});

test("the separators between the words that stay are kept as written", () => {
  assert.equal(setCollageOverride("> [!collage|a,  pw:gap=2,b]", "gap", 3), "> [!collage|a,  pw:gap=3,b]");
  assert.equal(setCollageOverride("> [!collage|a,  pw:gap=2,b]", "gap", null), "> [!collage|a,b]");
  assert.equal(setCollageOverride("> [!collage|pw:gap=2, b c]", "gap", null), "> [!collage|b c]");
  assert.equal(setCollageOverride("> [!collage|a pw:gap=2]", "gap", null), "> [!collage|a]");
  assert.equal(setCollageOverride("> [!collage|wide ]", "gap", 2), "> [!collage|wide pw:gap=2]");
  assert.equal(setCollageOverride("> [!collage| pw:gap=2 ]", "gap", null), "> [!collage]");
  assert.equal(setCollageOverride("> [!collage| ]", "gap", 2), "> [!collage| pw:gap=2]");
});

test("a setting written without pw:, with a bad value or more than once becomes one token in the first one's place", () => {
  assert.equal(setCollageOverride("> [!collage|pw:gap=abc wide gap=3]", "gap", 5), "> [!collage|pw:gap=5 wide]");
  assert.equal(setCollageOverride("> [!collage|gap=3 wide pw:gap=]", "gap", null), "> [!collage|wide]");
});

test("a word that only looks like a setting is not one: no value, or a name Patchwork does not have", () => {
  assert.equal(setCollageOverride("> [!collage|gap pw:gap radius-x=1]", "gap", 2), "> [!collage|gap pw:gap radius-x=1 pw:gap=2]");
  assert.equal(setCollageOverride("> [!collage|gap pw:gap pw:gap=2]", "gap", null), "> [!collage|gap pw:gap]");
});

test("clearCollageOverrides removes only Patchwork's own settings", () => {
  assert.equal(clearCollageOverrides("> [!collage|wide pw:gap=2]"), "> [!collage|wide]");
  assert.equal(
    clearCollageOverrides("> [!collage-2a|wide pw:gap=2 radius=4 pw:height=1.2 pw:future=1 pw:frame=thick pw:frame-color=white pw:captions=overlay pw:aspect=1.2 fit pw:nofit PW:Fit PW:GAP=3 tall theme.dark]- T"),
    "> [!collage-2a|wide pw:future=1 pw:aspect=1.2 fit tall theme.dark]- T",
  );
});

test("reset removes an earlier version's fit setting with or without a value, and keeps a plain fit", () => {
  assert.equal(clearCollageOverrides("> [!collage|pw:fit=false pw:gap=2]"), "> [!collage]");
  assert.equal(clearCollageOverrides("> [!collage|wide pw:fit=1 pw:nofit=x PW:NoFit pw:fit]"), "> [!collage|wide]");
  assert.equal(clearCollageOverrides("> [!collage|fit fit=2 nofit=1 pw:gap=2]"), "> [!collage|fit fit=2 nofit=1]");
});

test("formatCollageMetadata writes every setting under its header name, in one order", () => {
  assert.equal(
    formatCollageMetadata({ aspect: 1.23456, captions: "overlay", frameColor: "white", frame: "thick", height: 1.2, radius: 12, gap: 2 }),
    "pw:gap=2 pw:radius=12 pw:height=1.2 pw:frame=thick pw:frame-color=white pw:captions=overlay pw:aspect=1.235",
  );
  assert.equal(formatCollageMetadata({ gap: 0, radius: undefined }), "pw:gap=0");
});

test("picking, pinning and fitting a layout keep words Patchwork does not know", () => {
  const auto = "> [!collage|wide pw:gap=2 pw:future=1]\n> ![[a.jpg]]\n> ![[b.jpg]]";
  const pinned = pinLayout(auto, "2a", 1.5);
  assert.equal(pinned.split("\n")[0], "> [!collage-2a|wide pw:gap=2 pw:future=1 pw:aspect=1.5]");
  assert.equal(withTemplateId(pinned, "2b").split("\n")[0], "> [!collage-2b|wide pw:gap=2 pw:future=1]");
  assert.equal(fitLayoutShape(pinned, 2, 1.2).split("\n")[0], "> [!collage-2a|wide pw:gap=2 pw:future=1 pw:aspect=2 pw:height=1]");
  assert.equal(fitLayoutShape("> [!collage-2a|wide pw:height=1.3]\n> ![[a.jpg]]", 2, 1).split("\n")[0], "> [!collage-2a|wide pw:aspect=2]");
  assert.equal(fitTemplateToCount(pinned + "\n> ![[c.jpg]]", () => 2).split("\n")[0], "> [!collage|wide pw:gap=2 pw:future=1]");
});

test("splitting a collage keeps words Patchwork does not know in every part", () => {
  const text = "> [!collage-3a|wide pw:gap=2 pw:aspect=1.2 pw:future=1]- T\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]";
  assert.equal(
    splitCollage(text, [2, 1]),
    "> [!collage|wide pw:gap=2 pw:future=1]- T\n> ![[a.jpg]]\n> ![[b.jpg]]\n\n> [!collage|wide pw:gap=2 pw:future=1]\n> ![[c.jpg]]",
  );
});
