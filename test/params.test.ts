import { fenceTracker } from "../src/core/noteStructure.ts";
import { findEmbedSpans, matchEmbedAt } from "../src/core/params.ts";
import { parseCalloutType } from "../src/core/header.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { groupRuns, parseParams, parseAlt, parseImageLine, findImageRuns, isImageTarget, targetFile, hasInvertFlag, cropAspect, formatCrop, cropChoice, CROP_PRESETS } from "../src/core/params.ts";

test("parseParams: caption, focus, solo", () => {
  const p = parseParams(["Harbour at dawn", "pw:focus=30,20", "pw:solo"]);
  assert.equal(p.caption, "Harbour at dawn");
  assert.deepEqual(p.focus, { x: 30, y: 20 });
  assert.equal(p.solo, true);
});

test("parseParams: focus is clamped and bad values ignored", () => {
  assert.deepEqual(parseParams(["pw:focus=150,-5"]).focus, { x: 100, y: 0 });
  assert.equal(parseParams(["pw:focus=abc"]).focus, undefined);
  assert.equal(parseParams(["pw:focus=10"]).focus, undefined);
});

test("parseParams: crop ratio keeps width and height as written", () => {
  assert.deepEqual(parseParams(["pw:crop=16:9"]).crop, { w: 16, h: 9 });
  assert.deepEqual(parseParams(["pw:crop=1/1"]).crop, { w: 1, h: 1 });
  assert.deepEqual(parseParams(["pw:crop=2.39:1"]).crop, { w: 2.39, h: 1 });
  assert.equal(parseParams(["pw:crop=0:1"]).crop, undefined);
  assert.equal(parseParams(["pw:crop=wide"]).crop, undefined);
});

test("cropAspect: width over height, undefined without a crop", () => {
  assert.equal(cropAspect({ w: 16, h: 9 }), 16 / 9);
  assert.equal(cropAspect(undefined), undefined);
});

test("formatCrop: writes the ratio the way the parameter takes it", () => {
  assert.equal(formatCrop({ w: 16, h: 9 }), "16:9");
  assert.equal(formatCrop({ w: 2.39, h: 1 }), "2.39:1");
});

test("CROP_PRESETS: every preset parses back to itself, landscape and portrait grouped", () => {
  assert.deepEqual(CROP_PRESETS.map((p) => p.value), ["1:1", "4:3", "3:2", "16:9", "3:4", "2:3"]);
  for (const p of CROP_PRESETS) assert.equal(formatCrop(parseParams([`pw:crop=${p.value}`]).crop!), p.value);
  assert.deepEqual(CROP_PRESETS.filter((p) => p.group === "Portrait").map((p) => p.value), ["3:4", "2:3"]);
});

test("cropChoice: none, a preset (also when written another way), or the hand-written ratio", () => {
  assert.deepEqual(cropChoice(undefined), { value: "", custom: false });
  assert.deepEqual(cropChoice({ w: 16, h: 9 }), { value: "16:9", custom: false });
  assert.deepEqual(cropChoice({ w: 32, h: 18 }), { value: "16:9", custom: false });
  assert.deepEqual(cropChoice({ w: 5, h: 4 }), { value: "5:4", custom: true });
});

test("parseParams: span must be an integer 1..9", () => {
  // pw:span is reserved for Collage v2 and ignored today, never a caption.
  assert.deepEqual(parseParams(["pw:span=2"]), { solo: false });
});

test("parseParams: bare number is Obsidian width, not a caption", () => {
  const p = parseParams(["200"]);
  assert.equal(p.width, 200);
  assert.equal(p.caption, undefined);
  assert.equal(parseParams(["200x100"]).width, 200);
});

test("parseParams: unknown pw: param is dropped, not used as caption; first text wins", () => {
  const p = parseParams(["pw:nope=1", "First", "Second"]);
  assert.equal(p.caption, "First");
});

test("parseAlt splits on pipes", () => {
  assert.deepEqual(parseAlt("Market|pw:focus=50,0").focus, { x: 50, y: 0 });
});

test("isImageTarget", () => {
  assert.ok(isImageTarget("a.JPG"));
  assert.ok(isImageTarget("folder/a.webp"));
  assert.ok(!isImageTarget("note"));
  assert.ok(!isImageTarget("doc.pdf"));
});

test("targetFile: the file a link names, without its # ending (PAT-210)", () => {
  assert.equal(targetFile("sa-zebra.jpg"), "sa-zebra.jpg");
  assert.equal(targetFile("sa-zebra.jpg#invert"), "sa-zebra.jpg");
  assert.equal(targetFile("img/a.png#^block"), "img/a.png");
  // Spaces around a markdown embed's address are not part of the name.
  assert.equal(targetFile(" img/a.png #invert"), "img/a.png");
  assert.equal(targetFile("img/a.png#Heading#invert"), "img/a.png");
  // A markdown embed writes spaces as %20.
  assert.equal(targetFile("my%20folder/a%20b.png#invert"), "my folder/a b.png");
  // Not an encoding: kept as written.
  assert.equal(targetFile("100%.png#invert"), "100%.png");
  // The size is a segment of its own, never part of the target.
  const sized = parseImageLine("![[diagram.png#invert|300]]");
  assert.equal(sized![0].target, "diagram.png#invert");
  assert.equal(targetFile(sized![0].target), "diagram.png");
  assert.equal(targetFile(parseImageLine("![300](img/diagram.png#invert)")![0].target), "img/diagram.png");
});

test("hasInvertFlag: Obsidian's #invert flag is the end of the link", () => {
  assert.ok(hasInvertFlag("diagram.png#invert"));
  assert.ok(hasInvertFlag("img/a%20b.png#invert"));
  assert.ok(hasInvertFlag(" diagram.png#invert "));
  assert.ok(!hasInvertFlag("diagram.png"));
  assert.ok(!hasInvertFlag("diagram.png#inverted"));
  assert.ok(!hasInvertFlag("diagram.png#invert-colours"));
  assert.ok(!hasInvertFlag("diagram.png#Invert"));
  assert.ok(!hasInvertFlag("my#invert/diagram.png"));
});

test("parseImageLine: wikilink with params", () => {
  const r = parseImageLine("![[b.jpg|Caption text|pw:focus=30,20]]");
  assert.equal(r?.length, 1);
  assert.equal(r![0].target, "b.jpg");
  assert.equal(r![0].params.caption, "Caption text");
  assert.deepEqual(r![0].params.focus, { x: 30, y: 20 });
});

test("parseImageLine: markdown image, with title and angle brackets", () => {
  assert.equal(parseImageLine("![alt](images/a.jpg)")![0].target, "images/a.jpg");
  assert.equal(parseImageLine('![alt](a.jpg "Title")')![0].target, "a.jpg");
  assert.equal(parseImageLine("![alt](<my pic.jpg>)")![0].target, "my pic.jpg");
});

test("parseImageLine: rejects text, notes, and links around images", () => {
  assert.equal(parseImageLine("Some text ![[a.jpg]]"), null);
  assert.equal(parseImageLine("![[a.jpg]] trailing"), null);
  assert.equal(parseImageLine("![[some note]]"), null);
  assert.equal(parseImageLine("[![[a.jpg]]](https://x.com)"), null);
  assert.equal(parseImageLine(""), null);
});

test("parseImageLine: same-line embeds only when enabled", () => {
  const line = "![[a.jpg]] ![[b.jpg]] ![c](c.png)";
  assert.equal(parseImageLine(line, false), null);
  assert.equal(parseImageLine(line, true)?.length, 3);
  // Pictures written right next to each other count too, for both kinds of embed.
  assert.equal(parseImageLine("![[a.jpg]]![[b.jpg]]", true)?.length, 2);
  assert.equal(parseImageLine("![](a.jpg)![](b.jpg)", true)?.length, 2);
  assert.equal(parseImageLine("![[a.jpg]]![](b.jpg)  ![[c.png]]", true)?.length, 3);
  assert.equal(parseImageLine("![[a.jpg]]![[b.jpg]]", false), null);
  assert.equal(parseImageLine("![[a.jpg]]text", true), null);
});

test("findImageRuns: groups consecutive lines, blank line splits", () => {
  const lines = ["![[a.jpg]]", "![[b.jpg]]", "", "![[c.jpg]]", "![[d.jpg]]", "![[e.jpg]]"];
  const runs = findImageRuns(lines);
  assert.equal(runs.length, 2);
  assert.deepEqual([runs[0].startLine, runs[0].endLine, runs[0].embeds.length], [0, 1, 2]);
  assert.deepEqual([runs[1].startLine, runs[1].endLine, runs[1].embeds.length], [3, 5, 3]);
});

test("findImageRuns: lone image and image-after-blank are not runs", () => {
  assert.equal(findImageRuns(["![[a.jpg]]"]).length, 0);
  assert.equal(findImageRuns(["![[a.jpg]]", "", "![[b.jpg]]"]).length, 0);
});

test("findImageRuns: text anywhere in the paragraph disqualifies the whole paragraph", () => {
  assert.equal(findImageRuns(["text", "![[a.jpg]]", "![[b.jpg]]"]).length, 0);
  assert.equal(findImageRuns(["![[a.jpg]]", "![[b.jpg]]", "text after"]).length, 0);
  assert.equal(findImageRuns(["![[a.jpg]]", "text", "![[b.jpg]]"]).length, 0);
});

test("findImageRuns: a heading, list item, quote or rule ends the paragraph", () => {
  assert.equal(findImageRuns(["## Title", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["- item", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["> quote", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["intro", "", "---", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
});

test("findImageRuns: pw:solo is excluded and splits the run", () => {
  const runs = findImageRuns(["![[a.jpg]]", "![[b.jpg|pw:solo]]", "![[c.jpg]]", "![[d.jpg]]"]);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].startLine, 2);
});

test("findImageRuns: skips frontmatter and code fences", () => {
  const lines = ["---", "x: 1", "---", "```", "![[a.jpg]]", "![[b.jpg]]", "```", "![[c.jpg]]", "![[d.jpg]]"];
  const runs = findImageRuns(lines);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].startLine, 7);
});

test("findImageRuns: same-line mode counts embeds on one line", () => {
  assert.equal(findImageRuns(["![[a.jpg]] ![[b.jpg]]"], false).length, 0);
  assert.equal(findImageRuns(["![[a.jpg]] ![[b.jpg]]"], true).length, 1);
});

test("parseCalloutType", () => {
  assert.deepEqual(parseCalloutType("collage"), { templateId: null });
  assert.deepEqual(parseCalloutType("Collage-3B"), { templateId: "3b" });
  assert.equal(parseCalloutType("note"), null);
  assert.equal(parseCalloutType("collages"), null);
});


test("groupRuns: runs of two or more, solo splits and is excluded", () => {
  assert.deepEqual(groupRuns([false, false, false]), [[0, 2]]);
  assert.deepEqual(groupRuns([false]), []);
  assert.deepEqual(groupRuns([false, true, false, false]), [[2, 3]]);
  assert.deepEqual(groupRuns([false, false, true, false, false, false]), [[0, 1], [3, 5]]);
  assert.deepEqual(groupRuns([true, true]), []);
  assert.deepEqual(groupRuns([]), []);
});

test("findImageRuns: reports plain stacked lines (solo and leftovers) for spacing", () => {
  const lines = ["![[a.jpg]]", "![[b.jpg|pw:solo]]", "![[c.jpg]]", "![[d.jpg]]", "![[e.jpg|pw:solo]]", "![[f.jpg|pw:solo]]"];
  const stacked: number[] = [];
  const runs = findImageRuns(lines, false, stacked);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[2, 3]]);
  assert.deepEqual(stacked, [1, 5]); // b follows plain a; f follows plain e; the run (c, d) is a gallery, so no extra spacing
});

test("findImageRuns: a single image or blank-separated images are not stacked", () => {
  const stacked: number[] = [];
  findImageRuns(["![[a.jpg]]", "", "![[b.jpg]]"], false, stacked);
  assert.deepEqual(stacked, []);
});

test("a shorter fence inside a longer one does not end the code block", () => {
  assert.equal(findImageRuns(["````", "```", "![[a.jpg]]", "![[b.jpg]]", "```", "````"]).length, 0);
  assert.equal(findImageRuns(["~~~", "```", "~~~", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
});

test("a closing fence may have trailing spaces; one with text after it does not close", () => {
  assert.deepEqual(findImageRuns(["```", "code", "```   ", "![[a.jpg]]", "![[b.jpg]]"]).map((r) => r.startLine), [3]);
  assert.deepEqual(findImageRuns(["```", "code", "``` js", "![[a.jpg]]", "![[b.jpg]]"]), []);
});

test("an angle bracket on one side only is part of a markdown image's target", () => {
  assert.equal(parseImageLine("![x](<a.jpg)")?.[0].target, "<a.jpg");
  assert.equal(parseImageLine("![x](a.jpg>)"), null); // "a.jpg>" is not an image name
});

test("findImageRuns: a paragraph of pictures that all stand alone gets no extra spacing, as in Reading view (PAT-123)", () => {
  const stacked: number[] = [];
  findImageRuns(["![[a.jpg|pw:solo]]", "![[b.jpg|pw:solo]]"], false, stacked);
  assert.deepEqual(stacked, []);
  findImageRuns(["![[a.jpg|pw:float=left]]", "![[b.jpg|pw:solo]]", "![[c.jpg|pw:center]]"], false, stacked);
  assert.deepEqual(stacked, []);
  // With a gallery in the same paragraph, the pictures beside it are spaced like it.
  findImageRuns(["![[a.jpg|pw:solo]]", "![[b.jpg|pw:solo]]", "![[c.jpg]]", "![[d.jpg]]"], false, stacked);
  assert.deepEqual(stacked, [1]);
});

test("fenceTracker: true for opening and closing fences only, open in between", () => {
  const fence = fenceTracker();
  assert.equal(fence.line("text"), false);
  assert.equal(fence.open, false);
  assert.equal(fence.line("```"), true);
  assert.equal(fence.open, true);
  assert.equal(fence.line("``` js"), false); // text after it: code, not a fence
  assert.equal(fence.line("~~~"), false); // another character: code
  assert.equal(fence.line("```  "), true);
  assert.equal(fence.open, false);
});

test("matchEmbedAt: null for embeds that are not pictures and for other text", () => {
  assert.equal(matchEmbedAt("![[note]]"), null);
  assert.equal(matchEmbedAt("![x](doc.pdf)"), null);
  assert.equal(matchEmbedAt("plain"), null);
});

test("spaces inside a wikilink, a markdown target, or around a line are not part of the picture", () => {
  assert.equal(parseImageLine("![[ a.jpg ]]")?.[0].target, "a.jpg");
  assert.equal(parseImageLine("  ![[a.jpg]]  ")?.[0].target, "a.jpg");
  assert.equal(isImageTarget("a.jpg "), true);
  assert.equal(isImageTarget("a.jpg #section"), true);
});

test("parseParams: spaces after = and around a float side are ignored", () => {
  assert.equal(parseParams(["pw:caption= Hi"]).caption, "Hi");
  assert.equal(parseParams(["pw:float=left ,30"]).float, "left");
  assert.equal(parseParams(["pw:float=left ,30"]).floatWidth, 30);
});

test("parseParams: a crop with a zero side is ignored", () => {
  assert.equal(parseParams(["pw:crop=1:0"]).crop, undefined);
  assert.equal(parseParams(["pw:crop=0:1"]).crop, undefined);
});

test("pictures sharing a line count only with same-line on", () => {
  assert.equal(parseImageLine("![[a.jpg]] ![[b.jpg]]"), null);
  assert.deepEqual(findImageRuns(["![[a.jpg]] ![[b.jpg]]"]), []);
  assert.equal(findImageRuns(["![[a.jpg]] ![[b.jpg]]"], true).length, 1);
});

test("findImageRuns: a line of spaces ends a paragraph like a blank line", () => {
  const runs = findImageRuns(["![[a.jpg]]", "![[b.jpg]]", "   ", "![[c.jpg]]", "![[d.jpg]]"]);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[0, 1], [3, 4]]);
});

test("a markdown image whose name has brackets is recognised", () => {
  assert.equal(parseImageLine("![](photo%20(1).jpg)")?.[0].target, "photo%20(1).jpg");
  assert.equal(findEmbedSpans("![a](x(2).png) tail)")[0].text, "![a](x(2).png)");
});

test("findImageRuns: pictures in indented code or the properties are never a gallery (PAT-222)", () => {
  assert.deepEqual(findImageRuns(["Text", "", "    ![[a.jpg]]", "    ![[b.jpg]]", "", "after"]), []);
  assert.deepEqual(findImageRuns(["", "\t![[a.jpg]]", "\t![[b.jpg]]"]), []);
  assert.deepEqual(findImageRuns(["    ![[a.jpg]] ![[b.jpg]]"], true), []);
  // A first line of `---` never closed: the editor shows the whole note as properties.
  assert.deepEqual(findImageRuns(["---", "![[a.jpg]]", "![[b.jpg]]"]), []);
  // Straight under a heading or a code block it is code without a blank line; under a rule Live Preview draws the pictures.
  assert.deepEqual(findImageRuns(["# H", "    ![[a.jpg]]", "    ![[b.jpg]]"]), []);
  assert.equal(findImageRuns(["***", "    ![[a.jpg]]", "    ![[b.jpg]]"]).length, 1);
  assert.deepEqual(findImageRuns(["```", "```", "    ![[a.jpg]]", "    ![[b.jpg]]"]), []);
  // No plain stacked pictures are reported from code either.
  const stacked: number[] = [];
  findImageRuns(["    ![[a.jpg]]", "    ![[b.jpg]]", "    ![[c.jpg]]"], false, stacked);
  assert.deepEqual(stacked, []);
});

test("findImageRuns: a real gallery next to indented code is still found (PAT-222)", () => {
  const runs = findImageRuns(["    ![[a.jpg]]", "    ![[b.jpg]]", "![[c.jpg]]", "![[d.jpg]]"]);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[2, 3]]);
  // A little indentation is not code, and a line that far in straight after text continues its paragraph.
  assert.equal(findImageRuns(["Text", "", "  ![[a.jpg]]", "   ![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["![[a.jpg]]", "    ![[b.jpg]]"]).length, 1);
});

test("findImageRuns: pictures indented under a list item are never a gallery (PAT-222)", () => {
  assert.deepEqual(findImageRuns(["- item", "  ![[a.jpg]]", "  ![[b.jpg]]"]), []);
  assert.deepEqual(findImageRuns(["1. item", "    ![[a.jpg]]", "    ![[b.jpg]]"]), []);
  // Also after a blank line: still the item's content.
  assert.deepEqual(findImageRuns(["- item", "", "  ![[a.jpg]]", "  ![[b.jpg]]", "", "\t![[c.jpg]]", "\t![[d.jpg]]"]), []);
  // Nor are unindented pictures that go on with a paragraph of the item's own text.
  assert.deepEqual(findImageRuns(["- item", "  text", "![[a.jpg]]", "![[b.jpg]]"]), []);
  assert.deepEqual(findImageRuns(["- item", "  ![[a.jpg]]", "![[b.jpg]]", "![[c.jpg]]"]), []);
  // Straight after the item's first line, Live Preview draws them on their own.
  assert.equal(findImageRuns(["- item", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["- item", "\t- nested", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["- item", "![[a.jpg]]", "![[b.jpg]]", "\t- nested"]).length, 1);
  // Nor after the item's own code block, but an unindented line ends the list.
  assert.deepEqual(findImageRuns(["- item", "  ```", "  x", "  ```", "  ![[a.jpg]]", "  ![[b.jpg]]"]), []);
  assert.equal(findImageRuns(["- item", "more", "", "  ![[a.jpg]]", "  ![[b.jpg]]"]).length, 1);
  // Not as far in as the item's text, after a blank line, they are outside the list.
  assert.equal(findImageRuns(["1. item", "", "  ![[a.jpg]]", "  ![[b.jpg]]"]).length, 1);
  // A rule written with spaces starts no list.
  for (const rule of ["* * *", "- - -", "_ _ _"]) assert.equal(findImageRuns([rule, "", "  ![[a.jpg]]", "  ![[b.jpg]]"]).length, 1, rule);
  // Once an unindented line ends the list, pictures are a gallery again.
  const runs = findImageRuns(["- item", "  ![[a.jpg]]", "", "Text", "", "![[c.jpg]]", "![[d.jpg]]"]);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[5, 6]]);
});

test("findImageRuns: pictures below a list item that starts with code, or below a deeply indented quote line (PAT-222)", () => {
  const runs = (text: string) => findImageRuns(`${text}\n![[a.jpg]]\n![[b.jpg]]`.split("\n"), true).length;
  assert.equal(runs("1. ```bash\n   npm install\n   ```\n\nText\n"), 1);
  // A task box, any character in it, and a closing line at the marker's own indentation.
  assert.equal(runs("- [ ] ```bash\n  npm i\n  ```\n\nText\n"), 1);
  assert.equal(runs("- [x] ```\n  npm i\n  ```\n- [ ] next\n"), 1);
  assert.equal(runs("1. ```bash\nnpm i\n```\n\nText\n"), 1);
  // Two markers: no code block opens, so the closing line opens one.
  assert.equal(runs("- - ```\n    x\n\nText\n"), 1);
  assert.equal(runs("- - ```\n    x\n    ```\n\nText\n"), 0);
  assert.equal(runs("- ```npm i```\n"), 1);
  assert.equal(runs("1. ```bash\n   npm install"), 0);
  assert.equal(findImageRuns(["- ", "  ![[a.jpg]]", "  ![[b.jpg]]"], true).length, 0);
});
