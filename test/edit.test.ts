import test from "node:test";
import assert from "node:assert/strict";
import { appendEmbed, insertEmbed, moveToGap, replaceEmbed, moveEmbed, removeEmbed, swapEmbeds } from "../src/core/edit.ts";
import { blankAfter, convertBlock, convertPadding, collageToGallery, galleryToCollage, splitCollage, removeStrayCollageHeaders } from "../src/core/convert.ts";
import { cleanCaption, setCaptionOnEmbed, setEmbedCaption, setEmbedParam, setParamOnEmbed, setEmbedFloat, setEmbedAlign, embedForCollage, embedForGallery } from "../src/core/embedEdit.ts";
import { fitTemplateToCount, withTemplateId, setTemplateId, withOverride, fitLayoutShape, useLayoutShape } from "../src/core/layoutEdit.ts";
import { readBlockLines } from "../src/core/block.ts";
import { quoteBlockAround } from "../src/core/header.ts";
import { findEmbedSpans } from "../src/core/embed.ts";
import { parseAlt } from "../src/core/params.ts";
import { readNote } from "./read-note.ts";

const block = "> [!collage-3b]\n> ![[a.jpg]]\n> ![[b.jpg|Caption]]\n> ![c](img/c.png)";

test("findEmbedSpans: finds wikilink and markdown embeds with positions, skips non-images", () => {
  const spans = findEmbedSpans("text ![[a.jpg]] and ![x](b.png) ![[note]] [link](c.png)");
  assert.deepEqual(spans.map((s) => s.text), ["![[a.jpg]]", "![x](b.png)"]);
  assert.equal(spans[0].from, 5);
});

test("quoteBlockAround", () => {
  const lines = ["intro", "> [!collage]", "> ![[a.jpg]]", ">", "> ![[b.jpg]]", "", "after"];
  assert.deepEqual(quoteBlockAround(lines, 1), { start: 1, end: 4 });
  assert.deepEqual(quoteBlockAround(lines, 3), { start: 1, end: 4 });
  assert.equal(quoteBlockAround(lines, 0), null);
  assert.equal(quoteBlockAround(lines, 99), null);
});

test("edits keep a link's #invert ending (PAT-210)", () => {
  const gallery = "![[a.png#invert]]\n![[b.jpg|Caption]]\n![c](img/c.png#invert)";
  assert.equal(swapEmbeds(gallery, 0, 2), "![c](img/c.png#invert)\n![[b.jpg|Caption]]\n![[a.png#invert]]");
  assert.equal(moveEmbed(gallery, 0, 2), "![[b.jpg|Caption]]\n![c](img/c.png#invert)\n![[a.png#invert]]");
  assert.equal(removeEmbed(gallery, 1), "![[a.png#invert]]\n![c](img/c.png#invert)");
  assert.equal(setEmbedCaption("![[a.png#invert]]", "Circuit"), "![[a.png#invert|Circuit]]");
  assert.equal(setEmbedParam("![[a.png#invert|300]]", "crop", "1:1"), "![[a.png#invert|pw:crop=1:1|300]]");
  assert.equal(setEmbedParam("![x](img/c.png#invert)", "focus", "30,20"), "![x|pw:focus=30,20](img/c.png#invert)");
  assert.equal(setEmbedFloat("![[a.png#invert]]", "left", 40), "![[a.png#invert|pw:float=left,40]]");
  // A dragged picture joining a collage or a gallery drops its float, not its link's ending.
  assert.equal(embedForCollage("![[a.png#invert|pw:float=left,40]]"), "![[a.png#invert]]");
  assert.equal(embedForGallery("![[a.png#invert|pw:center]]"), "![[a.png#invert]]");
  const collage = galleryToCollage(gallery);
  assert.deepEqual(findEmbedSpans(collage).map((s) => s.embed.target), ["a.png#invert", "b.jpg", "img/c.png#invert"]);
  assert.deepEqual(findEmbedSpans(collageToGallery(collage)!).map((s) => s.embed.target), ["a.png#invert", "b.jpg", "img/c.png#invert"]);
  assert.deepEqual(findEmbedSpans(splitCollage("> [!collage]\n> ![[a.png#invert]]\n> ![[b.jpg]]\n> ![[c.png#invert]]\n> ![[d.jpg]]", [2, 2])!).map((s) => s.embed.target), ["a.png#invert", "b.jpg", "c.png#invert", "d.jpg"]);
});

test("swapEmbeds swaps the embed text and keeps everything around it", () => {
  assert.equal(
    swapEmbeds(block, 0, 2),
    "> [!collage-3b]\n> ![c](img/c.png)\n> ![[b.jpg|Caption]]\n> ![[a.jpg]]",
  );
  assert.equal(swapEmbeds(block, 2, 0), swapEmbeds(block, 0, 2)); // order of arguments does not matter
  assert.equal(swapEmbeds(block, 1, 1), block);
  assert.equal(swapEmbeds(block, 0, 9), block); // out of range: unchanged
});

test("swapEmbeds works on embeds sharing a line", () => {
  assert.equal(swapEmbeds("![[a.jpg]] ![[b.jpg]]", 0, 1), "![[b.jpg]] ![[a.jpg]]");
});

test("moveEmbed shifts the others", () => {
  assert.equal(moveEmbed("![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]", 0, 2), "![[b.jpg]]\n![[c.jpg]]\n![[a.jpg]]");
  assert.equal(moveEmbed("![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]", 2, 0), "![[c.jpg]]\n![[a.jpg]]\n![[b.jpg]]");
  assert.equal(moveEmbed("![[a.jpg]]\n![[b.jpg]]", 1, 1), "![[a.jpg]]\n![[b.jpg]]");
});

test("removeEmbed removes the embed and its now-empty quote line", () => {
  assert.equal(removeEmbed(block, 1), "> [!collage-3b]\n> ![[a.jpg]]\n> ![c](img/c.png)");
  assert.equal(removeEmbed(block, 0), "> [!collage-3b]\n> ![[b.jpg|Caption]]\n> ![c](img/c.png)");
  assert.equal(removeEmbed(block, 2), "> [!collage-3b]\n> ![[a.jpg]]\n> ![[b.jpg|Caption]]");
});

test("removeEmbed takes the whole line of a picture in a quote in a quote", () => {
  assert.equal(removeEmbed("> > ![[a.jpg]]\n> > ![[b.jpg]]", 1), "> > ![[a.jpg]]");
});

test("removeEmbed takes a gallery's first picture without leaving a blank first line", () => {
  assert.equal(removeEmbed("![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]", 0), "![[b.jpg]]\n![[c.jpg]]");
  assert.equal(removeEmbed("![[a.jpg]]", 0), "");
});

test("removeEmbed keeps a line that still has other content", () => {
  assert.equal(removeEmbed("> words ![[a.jpg]] more", 0), "> words  more");
  assert.equal(removeEmbed("![[a.jpg]] ![[b.jpg]]", 0), " ![[b.jpg]]");
});

test("setTemplateId changes only the type, keeping fold marker and title", () => {
  assert.equal(setTemplateId("> [!collage-3b]", "4a"), "> [!collage-4a]");
  assert.equal(setTemplateId("> [!collage-3b]- My trip", "5e"), "> [!collage-5e]- My trip");
  assert.equal(setTemplateId("> [!collage]+", "2a"), "> [!collage-2a]+");
  assert.equal(setTemplateId("> [!collage-3b]", null), "> [!collage]");
  assert.equal(setTemplateId("> [!note]", "2a"), "> [!note]"); // not a collage: unchanged
});

test("setEmbedParam adds, replaces and removes a parameter without touching the link", () => {
  assert.equal(setEmbedParam("![[a.jpg]]", "focus", "30,20"), "![[a.jpg|pw:focus=30,20]]");
  assert.equal(setEmbedParam("![[a.jpg|Cap]]", "focus", "30,20"), "![[a.jpg|Cap|pw:focus=30,20]]");
  assert.equal(setEmbedParam("![[a.jpg|Cap|pw:focus=1,2]]", "focus", "50,60"), "![[a.jpg|Cap|pw:focus=50,60]]");
  assert.equal(setEmbedParam("![[a.jpg|Cap|pw:focus=1,2]]", "focus", null), "![[a.jpg|Cap]]");
  assert.equal(setEmbedParam("![[a.jpg|pw:focus=1,2]]", "focus", null), "![[a.jpg]]");
  assert.equal(setEmbedParam("![[a.jpg]]", "solo", ""), "![[a.jpg|pw:solo]]");
  assert.equal(setEmbedParam("![[a.jpg|pw:solo]]", "solo", null), "![[a.jpg]]");
});

test("setEmbedParam on a Markdown image puts the parameter in the alt text", () => {
  assert.equal(setEmbedParam("![alt](img/a.png)", "focus", "10,90"), "![alt|pw:focus=10,90](img/a.png)");
  assert.equal(setEmbedParam("![](img/a.png)", "focus", "10,90"), "![pw:focus=10,90](img/a.png)");
  assert.equal(setEmbedParam("![alt|pw:focus=1,1](img/a.png)", "focus", null), "![alt](img/a.png)");
});

test("setEmbedParam leaves other pw: params alone and the result parses back", () => {
  const out = setEmbedParam("![[a.jpg|pw:solo]]", "focus", "25,75");
  assert.equal(out, "![[a.jpg|pw:solo|pw:focus=25,75]]");
  const p = parseAlt("pw:solo|pw:focus=25,75");
  assert.equal(p.solo, true);
  assert.deepEqual(p.focus, { x: 25, y: 75 });
});

test("setParamOnEmbed edits one embed inside a block", () => {
  assert.equal(
    setParamOnEmbed(block, 1, "focus", "40,10"),
    "> [!collage-3b]\n> ![[a.jpg]]\n> ![[b.jpg|Caption|pw:focus=40,10]]\n> ![c](img/c.png)",
  );
});

test("fitTemplateToCount: a template that no longer fits becomes Auto, keeping fold marker and title", () => {
  const counts = (id: string) => ({ "3b": 3, "4a": 4 } as Record<string, number>)[id];
  const two = "> [!collage-3b]- My trip\n> ![[a.jpg]]\n> ![[b.jpg]]";
  assert.equal(fitTemplateToCount(two, counts), "> [!collage]- My trip\n> ![[a.jpg]]\n> ![[b.jpg]]");
});

test("fitTemplateToCount: leaves matching, unknown and non-collage blocks alone", () => {
  const counts = (id: string) => ({ "3b": 3 } as Record<string, number>)[id];
  const three = "> [!collage-3b]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]";
  assert.equal(fitTemplateToCount(three, counts), three);
  const unknown = "> [!collage-zzz]\n> ![[a.jpg]]";
  assert.equal(fitTemplateToCount(unknown, counts), unknown);
  const auto = "> [!collage]\n> ![[a.jpg]]";
  assert.equal(fitTemplateToCount(auto, counts), auto);
  assert.equal(fitTemplateToCount("![[a.jpg]]\n![[b.jpg]]", counts), "![[a.jpg]]\n![[b.jpg]]");
});

test("withTemplateId changes only the header line", () => {
  assert.equal(withTemplateId(block, "4a"), "> [!collage-4a]\n> ![[a.jpg]]\n> ![[b.jpg|Caption]]\n> ![c](img/c.png)");
  assert.equal(withTemplateId(block, null).split("\n")[0], "> [!collage]");
  assert.equal(withTemplateId("> [!collage]", "2a"), "> [!collage-2a]");
});

test("collageToGallery strips the callout and keeps every image line and its parameters", () => {
  assert.equal(
    collageToGallery("> [!collage-3b]\n> ![[a.jpg|pw:focus=1,2]]\n>\n> ![[b.jpg]]\n> ![c](c.png)"),
    "![[a.jpg|pw:focus=1,2]]\n![[b.jpg]]\n![c](c.png)",
  );
});

test("collageToGallery refuses when the callout holds anything but images", () => {
  assert.equal(collageToGallery("> [!collage]\n> Some words\n> ![[a.jpg]]"), null);
  assert.equal(collageToGallery("> [!collage]"), null);
  assert.equal(collageToGallery("> [!note]\n> ![[a.jpg]]"), null);
});

test("galleryToCollage makes an Auto callout, and converting back round-trips", () => {
  const g = "![[a.jpg]]\n![[b.jpg|Cap]]";
  const c = galleryToCollage(g);
  assert.equal(c, "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg|Cap]]");
  assert.equal(collageToGallery(c), g);
});

test("replaceEmbed swaps the picture and drops the old parameters", () => {
  assert.equal(
    replaceEmbed("> [!collage]\n> ![[a.jpg|Cap|pw:focus=1,2]]\n> ![[b.jpg]]", 0, "![[new.png]]"),
    "> [!collage]\n> ![[new.png]]\n> ![[b.jpg]]",
  );
  assert.equal(replaceEmbed("![[a.jpg]]\n![[b.jpg]]", 5, "![[x]]"), "![[a.jpg]]\n![[b.jpg]]");
});

test("appendEmbed adds a line, quoted for a callout and plain for a gallery", () => {
  assert.equal(appendEmbed("> [!collage]\n> ![[a.jpg]]", "![[b.jpg]]"), "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]");
  assert.equal(appendEmbed("![[a.jpg]]\n![[b.jpg]]", "![[c.jpg]]"), "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]");
});

test("insertEmbed puts an image before the one at the gap, on its own line", () => {
  const g = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]";
  assert.equal(insertEmbed(g, 0, "![[n.jpg]]"), "![[n.jpg]]\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]");
  assert.equal(insertEmbed(g, 2, "![[n.jpg]]"), "![[a.jpg]]\n![[b.jpg]]\n![[n.jpg]]\n![[c.jpg]]");
  assert.equal(insertEmbed(g, 3, "![[n.jpg]]"), "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n![[n.jpg]]");
  assert.equal(insertEmbed(g, 9, "![[n.jpg]]"), appendEmbed(g, "![[n.jpg]]")); // past the end: appended
});

test("insertEmbed keeps a callout's quote marker and embeds sharing a line", () => {
  assert.equal(insertEmbed("> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]", 1, "![[n.jpg]]"), "> [!collage]\n> ![[a.jpg]]\n> ![[n.jpg]]\n> ![[b.jpg]]");
  assert.equal(insertEmbed("> > ![[a.jpg]]", 0, "![[n.jpg]]"), "> > ![[n.jpg]]\n> > ![[a.jpg]]"); // a quote in a quote
  assert.equal(insertEmbed("![[a.jpg]] ![[b.jpg]]", 1, "![[n.jpg]]"), "![[a.jpg]] ![[n.jpg]] ![[b.jpg]]");
  assert.equal(insertEmbed("", 0, "![[n.jpg]]"), "![[n.jpg]]"); // an empty gallery draft
});

test("moveToGap: where a picture lands when dropped in a gap, or null when it would not move", () => {
  // Gaps are numbered 0..n: gap g sits before picture g.
  assert.equal(moveToGap(0, 3, 4), 2); // first picture to between the 3rd and 4th
  assert.equal(moveToGap(0, 4, 4), 3); // to the end
  assert.equal(moveToGap(3, 0, 4), 0); // last picture to the start
  assert.equal(moveToGap(2, 1, 4), 1);
  assert.equal(moveToGap(1, 1, 4), null); // just before itself
  assert.equal(moveToGap(1, 2, 4), null); // just after itself
  assert.equal(moveToGap(1, 9, 4), null); // out of range
  assert.equal(moveEmbed("![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]", 0, moveToGap(0, 2, 3)!), "![[b.jpg]]\n![[a.jpg]]\n![[c.jpg]]");
});

test("appending to a collage then fitting its template switches an explicit template to Auto", () => {
  const counts = (id: string) => ({ "3b": 3 } as Record<string, number>)[id];
  const out = fitTemplateToCount(appendEmbed("> [!collage-3b]\n> ![[a]]\n> ![[b]]\n> ![[c]]", "![[d.jpg]]"), counts);
  assert.equal(out.split("\n")[0], "> [!collage]");
  assert.equal(out.split("\n").length, 5);
});

test("setEmbedCaption adds, changes and clears the caption without touching the link or parameters", () => {
  assert.equal(setEmbedCaption("![[a.jpg]]", "Harbour"), "![[a.jpg|Harbour]]");
  assert.equal(setEmbedCaption("![[a.jpg|pw:focus=1,2]]", "Harbour"), "![[a.jpg|Harbour|pw:focus=1,2]]");
  assert.equal(setEmbedCaption("![[a.jpg|Old|pw:focus=1,2]]", "New"), "![[a.jpg|New|pw:focus=1,2]]");
  assert.equal(setEmbedCaption("![[a.jpg|Old|pw:focus=1,2]]", ""), "![[a.jpg|pw:focus=1,2]]");
  assert.equal(setEmbedCaption("![[a.jpg|Old]]", null), "![[a.jpg]]");
  assert.equal(setEmbedCaption("![[a.jpg|200]]", "Cap"), "![[a.jpg|Cap|200]]"); // keeps Obsidian's width
});

test("setEmbedCaption on a Markdown image uses the alt text", () => {
  assert.equal(setEmbedCaption("![](a.png)", "Cap"), "![Cap](a.png)");
  assert.equal(setEmbedCaption("![Old|pw:focus=1,2](a.png)", "New"), "![New|pw:focus=1,2](a.png)");
});

test("cleanCaption removes characters that would break the embed", () => {
  assert.equal(cleanCaption("a | b [c]\n d"), "a b c d");
  assert.equal(setEmbedCaption("![[a.jpg]]", "x | y"), "![[a.jpg|x y]]");
});

test("setCaptionOnEmbed edits one embed in a block", () => {
  assert.equal(
    setCaptionOnEmbed("> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]", 1, "Second"),
    "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg|Second]]",
  );
});

test("splitCollage: separate collages in order, first keeps title and settings, others get a plain header", () => {
  const text = ["> [!collage-3d|pw:gap=2]- My trip", "> ![[a.jpg]]", "> ![[b.jpg|pw:focus=10,20]]", "> ![[c.jpg]]", "> ![[d.jpg]]", "> ![[e.jpg]]"].join("\n");
  assert.equal(
    splitCollage(text, [2, 3]),
    ["> [!collage|pw:gap=2]- My trip", "> ![[a.jpg]]", "> ![[b.jpg|pw:focus=10,20]]", "", "> [!collage|pw:gap=2]", "> ![[c.jpg]]", "> ![[d.jpg]]", "> ![[e.jpg]]"].join("\n"),
  );
});

test("splitCollage refuses sizes that do not fit, one-part splits and callouts with text, but allows any split point", () => {
  const text = ["> [!collage]", "> ![[a.jpg]]", "> ![[b.jpg]]", "> ![[c.jpg]]", "> ![[d.jpg]]"].join("\n");
  assert.equal(splitCollage(text, [0, 4]), null);
  assert.ok(splitCollage(text, [1, 3]));
  assert.ok(splitCollage(text, [3, 1]));
  assert.equal(splitCollage(text, [2, 3]), null);
  assert.equal(splitCollage(text, [4]), null);
  assert.ok(splitCollage(text, [2, 2]));
  assert.equal(splitCollage(text.replace("> ![[c.jpg]]", "> some words"), [2, 2]), null);
  assert.equal(splitCollage("![[a.jpg]]\n![[b.jpg]]", [1, 1]), null);
});

test("splitCollage and collageToGallery ignore a header left inside by joining two collages", () => {
  const joined = ["> [!collage]", "> ![[a.jpg]]", "> ![[b.jpg]]", "> [!collage]", "> ![[c.jpg]]", "> ![[d.jpg]]"].join("\n");
  assert.equal(splitCollage(joined, [2, 2]), ["> [!collage]", "> ![[a.jpg]]", "> ![[b.jpg]]", "", "> [!collage]", "> ![[c.jpg]]", "> ![[d.jpg]]"].join("\n"));
  assert.equal(collageToGallery(joined), "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n![[d.jpg]]");
});

test("removeStrayCollageHeaders keeps the real header and drops headers left inside", () => {
  const joined = ["> [!collage-3b|pw:gap=2]- Trip", "> ![[a.jpg]]", "> [!collage]", "> ![[b.jpg]]", "> [!collage-3a]", "> ![[c.jpg]]"].join("\n");
  assert.equal(removeStrayCollageHeaders(joined), ["> [!collage-3b|pw:gap=2]- Trip", "> ![[a.jpg]]", "> ![[b.jpg]]", "> ![[c.jpg]]"].join("\n"));
  const clean = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]";
  assert.equal(removeStrayCollageHeaders(clean), clean);
  assert.equal(removeStrayCollageHeaders("![[a.jpg]]\n> [!collage]"), "![[a.jpg]]\n> [!collage]");
});

test("a picture in a collage's title stays when the collage becomes a gallery (PAT-239)", () => {
  assert.equal(collageToGallery("> [!collage] ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]"), "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]");
  // Its settings stay, words beside it go with the title, and several go on a line each.
  assert.equal(
    collageToGallery("> [!collage-3b|pw:gap=2]- Trip ![[a.jpg|Dawn|pw:focus=1,2]] and ![b](b.png)\n> ![[c.jpg]]"),
    "![[a.jpg|Dawn|pw:focus=1,2]]\n![b](b.png)\n![[c.jpg]]",
  );
  assert.equal(collageToGallery("> [!collage] ![[a.jpg]] ![[b.jpg]]"), "![[a.jpg]]\n![[b.jpg]]");
  // The title of a collage joined below the first: its picture stays where it was written.
  assert.equal(
    collageToGallery("> [!collage] ![[a.jpg]]\n> ![[b.jpg]]\n> [!collage-2a] Then ![[c.jpg]]\n> ![[d.jpg]]"),
    "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n![[d.jpg]]",
  );
  assert.equal(collageToGallery("> [!collage] ![[a.jpg]]\n> Some words\n> ![[b.jpg]]"), null);
});

test("removeStrayCollageHeaders keeps the pictures in the title of a header left inside (PAT-239)", () => {
  assert.equal(
    removeStrayCollageHeaders("> [!collage] ![[a.jpg]]\n> ![[b.jpg]]\n> [!collage] Then ![[c.jpg|Dusk]] ![[d.jpg]]\n> ![[e.jpg]]"),
    "> [!collage] ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg|Dusk]]\n> ![[d.jpg]]\n> ![[e.jpg]]",
  );
});

test("an embed in a title that is not read as a picture is never dropped: Convert and Split refuse, and the header stays (PAT-239)", () => {
  const pictures = "> ![[a.jpg]]\n> ![[b.jpg]]";
  for (const embed of ["![Sea](http://example.com/photo)", "![[clip.mp4]]", "![[Note]]", "![[c.jpg]] ![Sea](http://example.com/photo)"]) {
    assert.equal(collageToGallery(`> [!collage] Trip ${embed}\n${pictures}`), null, embed);
    const joined = `> [!collage]\n${pictures}\n> [!collage] Then ${embed}\n> ![[d.jpg]]`;
    assert.equal(collageToGallery(joined), null, embed);
    assert.equal(removeStrayCollageHeaders(joined), joined, embed);
    assert.equal(splitCollage(joined, [1, 2]), null, embed);
  }
  // Only the header with the embed stays, and words with brackets are words.
  assert.equal(
    removeStrayCollageHeaders("> [!collage]\n> ![[a.jpg]]\n> [!collage] ![Sea](http://example.com/photo)\n> [!collage] Words\n> ![[b.jpg]]"),
    "> [!collage]\n> ![[a.jpg]]\n> [!collage] ![Sea](http://example.com/photo)\n> ![[b.jpg]]",
  );
  assert.equal(collageToGallery(`> [!collage] Trip [1] [[Note]]!\n${pictures}`), "![[a.jpg]]\n![[b.jpg]]");
});

test("a numeric caption survives, can be changed, and leaves a width alone", () => {
  const set = setEmbedCaption("![[a.jpg|300]]", "2024");
  assert.equal(set, "![[a.jpg|pw:caption=2024|300]]");
  assert.deepEqual([findEmbedSpans(set)[0].embed.params.caption, findEmbedSpans(set)[0].embed.params.width], ["2024", 300]);
  assert.equal(setEmbedCaption(set, "Summer"), "![[a.jpg|Summer|300]]");
  assert.equal(setEmbedCaption(set, null), "![[a.jpg|300]]");
});

test("withOverride sets and clears one setting on the collage header only", () => {
  const b = "> [!collage-3b|pw:gap=2] Trip\n> ![[a.jpg]]\n> ![[b.jpg]]";
  assert.equal(withOverride(b, "height", 1.3), "> [!collage-3b|pw:gap=2 pw:height=1.3] Trip\n> ![[a.jpg]]\n> ![[b.jpg]]");
  assert.equal(withOverride(withOverride(b, "height", 1.3), "height", null), b);
  assert.equal(withOverride("> [!collage]\n> ![[a.jpg]]", "height", 0.8), "> [!collage|pw:height=0.8]\n> ![[a.jpg]]");
  assert.equal(withOverride("> [!collage]", "height", 9), "> [!collage|pw:height=1.5]"); // clamped to the range
  assert.equal(withOverride("![[a.jpg]]\n![[b.jpg]]", "height", 1.2), "![[a.jpg]]\n![[b.jpg]]"); // a gallery has no header
});

test("fitLayoutShape keeps the shape and shows it at height 1", () => {
  const b = "> [!collage-3b|pw:gap=2 pw:height=1.4] Trip\n> ![[a.jpg]]";
  // Plugin default 1: the height override goes, so the collage is drawn at exactly the fitted shape.
  assert.equal(fitLayoutShape(b, 1.23456, 1), "> [!collage-3b|pw:gap=2 pw:aspect=1.235] Trip\n> ![[a.jpg]]");
  // Another default: height 1 is written so the default does not scale the fitted shape.
  assert.equal(fitLayoutShape(b, 1.5, 1.2), "> [!collage-3b|pw:gap=2 pw:height=1 pw:aspect=1.5] Trip\n> ![[a.jpg]]");
  // A shape kept from Auto is replaced.
  assert.equal(fitLayoutShape("> [!collage-2a|pw:aspect=2]", 0.9, 1), "> [!collage-2a|pw:aspect=0.9]");
});

test("useLayoutShape drops the kept shape and keeps the settings", () => {
  const b = "> [!collage-3b|pw:gap=2 pw:height=1.2 pw:aspect=0.9] Trip\n> ![[a.jpg]]";
  assert.equal(useLayoutShape(b), "> [!collage-3b|pw:gap=2 pw:height=1.2] Trip\n> ![[a.jpg]]");
  assert.equal(useLayoutShape("> [!collage-2a|pw:aspect=2]"), "> [!collage-2a]");
  assert.equal(useLayoutShape("> [!collage-2a]\n> ![[a.jpg]]"), "> [!collage-2a]\n> ![[a.jpg]]");
  // Auto keeps its locked shape (that is not a fit), and a gallery has no header.
  assert.equal(useLayoutShape("> [!collage|pw:aspect=1.2]"), "> [!collage|pw:aspect=1.2]");
  assert.equal(useLayoutShape("![[a.jpg]]\n![[b.jpg]]"), "![[a.jpg]]\n![[b.jpg]]");
});

test("fitLayoutShape leaves Auto collages and other text alone", () => {
  assert.equal(fitLayoutShape("> [!collage|pw:height=1.4]\n> ![[a.jpg]]", 1.5, 1), "> [!collage|pw:height=1.4]\n> ![[a.jpg]]");
  assert.equal(fitLayoutShape("![[a.jpg]]\n![[b.jpg]]", 1.5, 1), "![[a.jpg]]\n![[b.jpg]]");
});

test("setEmbedFloat: Left or Right adds pw:float with the default width when it has none", () => {
  assert.equal(setEmbedFloat("![[a.jpg]]", "right", 40), "![[a.jpg|pw:float=right,40]]");
  assert.equal(setEmbedFloat("![[a.jpg|Cap|300|pw:focus=20,30]]", "left", 35), "![[a.jpg|Cap|300|pw:focus=20,30|pw:float=left,35]]");
  assert.equal(setEmbedFloat("![[a.jpg|pw:float=right]]", "left", 40), "![[a.jpg|pw:float=left,40]]");
  assert.equal(setEmbedFloat("![[a.jpg|pw:float=right,wide]]", "left", 40), "![[a.jpg|pw:float=left,40]]");
});

test("setEmbedFloat: changing side keeps the width as written and the parameter where it was", () => {
  assert.equal(setEmbedFloat("![[a.jpg|Cap|pw:float=right,30|pw:solo]]", "left", 40), "![[a.jpg|Cap|pw:float=left,30|pw:solo]]");
  assert.equal(setEmbedFloat("![[a.jpg|pw:float=right, 35%]]", "left", 40), "![[a.jpg|pw:float=left, 35%]]");
  assert.equal(setEmbedFloat("![[a.jpg|PW:Float=Right,90]]", "left", 40), "![[a.jpg|pw:float=left,90]]");
  assert.equal(setEmbedFloat("![[a.jpg|pw:float=up,30]]", "right", 40), "![[a.jpg|pw:float=right,30]]");
  assert.equal(setEmbedFloat("![[a.jpg|pw:float=right,30]]", "right", 40), "![[a.jpg|pw:float=right,30]]");
  // The side it already has: nothing to change, not even a width added.
  assert.equal(setEmbedFloat("![[a.jpg|pw:float=right]]", "right", 40), "![[a.jpg|pw:float=right]]");
  assert.equal(setEmbedFloat("![[a.jpg|pw:float= Right ,wide]]", "right", 40), "![[a.jpg|pw:float= Right ,wide]]");
  assert.equal(setEmbedFloat("![[a.jpg|pw:float=right,30|pw:float=left]]", "left", 40), "![[a.jpg|pw:float=left,30]]");
});

test("setEmbedFloat: None removes pw:float and its width, and nothing else", () => {
  assert.equal(setEmbedFloat("![[a.jpg|Cap|pw:float=right,30|pw:solo]]", null, 40), "![[a.jpg|Cap|pw:solo]]");
  assert.equal(setEmbedFloat("![[a.jpg|pw:float=right]]", null, 40), "![[a.jpg]]");
  assert.equal(setEmbedFloat("![[a.jpg|Cap]]", null, 40), "![[a.jpg|Cap]]");
});

test("setEmbedFloat: markdown embeds keep their link and title", () => {
  assert.equal(setEmbedFloat("![Cap](a.jpg)", "right", 40), "![Cap|pw:float=right,40](a.jpg)");
  assert.equal(setEmbedFloat("![](a%20b.jpg \"Title\")", "left", 40), "![pw:float=left,40](a%20b.jpg \"Title\")");
  assert.equal(setEmbedFloat("![Cap|pw:float=left,30](a.jpg)", "right", 40), "![Cap|pw:float=right,30](a.jpg)");
  assert.equal(setEmbedFloat("![Cap|pw:float=left,30](a.jpg)", null, 40), "![Cap](a.jpg)");
});

test("setEmbedAlign: one alignment at a time, the rest of the embed kept", () => {
  assert.equal(setEmbedAlign("![[a.jpg|Cap]]", "center", 40), "![[a.jpg|Cap|pw:center]]");
  assert.equal(setEmbedAlign("![[a.jpg|pw:center|Cap]]", "center", 40), "![[a.jpg|pw:center|Cap]]");
  assert.equal(setEmbedAlign("![[a.jpg|pw:float=right,30|Cap]]", "center", 40), "![[a.jpg|Cap|pw:center]]");
  assert.equal(setEmbedAlign("![[a.jpg|pw:center|Cap]]", "left", 40), "![[a.jpg|Cap|pw:float=left,40]]");
  assert.equal(setEmbedAlign("![[a.jpg|pw:float=right,30|pw:center]]", "left", 40), "![[a.jpg|pw:float=left,30]]");
  assert.equal(setEmbedAlign("![[a.jpg|pw:center|pw:float=left]]", null, 40), "![[a.jpg]]");
  assert.equal(setEmbedAlign("![Cap|pw:center](a.jpg)", "right", 40), "![Cap|pw:float=right,40](a.jpg)");
  // Obsidian reads a size only at the end, so pw:center goes before it.
  assert.equal(setEmbedAlign("![[a.jpg|Cap|300]]", "center", 40), "![[a.jpg|Cap|pw:center|300]]");
  assert.equal(setEmbedAlign("![Cap|300x200](a.jpg)", "center", 40), "![Cap|pw:center|300x200](a.jpg)");
  assert.equal(setEmbedAlign("![[a.jpg|300]]", "center", 40), "![[a.jpg|pw:center|300]]");
});

test("blankAfter: a blank line only before text that would run into the block", () => {
  assert.equal(blankAfter("Some text"), "\n");
  assert.equal(blankAfter(""), "");
  assert.equal(blankAfter("   "), "");
  assert.equal(blankAfter(undefined), "");
});

test("convertPadding: into a gallery, text above or below is kept apart", () => {
  assert.deepEqual(convertPadding("gallery", "A paragraph.", "More text."), { pre: "\n", post: "\n" });
  assert.deepEqual(convertPadding("gallery", "", ""), { pre: "", post: "" });
  assert.deepEqual(convertPadding("gallery", undefined, undefined), { pre: "", post: "" });
  // A quote above is text too: the images would join it.
  assert.deepEqual(convertPadding("gallery", "> quoted", undefined), { pre: "\n", post: "" });
});

test("convertPadding: into a collage, only a quote above needs a blank line", () => {
  assert.deepEqual(convertPadding("collage", "A paragraph.", undefined), { pre: "", post: "" });
  assert.deepEqual(convertPadding("collage", "> [!note] Above", "Below"), { pre: "\n", post: "\n" });
  assert.deepEqual(convertPadding("collage", "  > quoted", ""), { pre: "\n", post: "" });
});

// Edge cases found by the mutation check (PAT-115): indexes at the ends of the range, the first and last
// image of a block, and two pictures on one line.

const three = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]";

test("swapEmbeds: -1 or the count leaves the text alone; the last index swaps", () => {
  assert.equal(swapEmbeds(block, -1, 0), block);
  assert.equal(swapEmbeds(block, 0, -1), block);
  assert.equal(swapEmbeds(block, 3, 0), block);
  assert.equal(swapEmbeds(block, 0, 3), block);
  assert.equal(swapEmbeds(block, 2, 1), "> [!collage-3b]\n> ![[a.jpg]]\n> ![c](img/c.png)\n> ![[b.jpg|Caption]]");
});

test("moveEmbed: -1 or the count leaves the text alone; the last index moves", () => {
  assert.equal(moveEmbed(three, -1, 0), three);
  assert.equal(moveEmbed(three, 0, -1), three);
  assert.equal(moveEmbed(three, 3, 0), three);
  assert.equal(moveEmbed(three, 0, 3), three);
  assert.equal(moveEmbed(three, 1, 2), "![[a.jpg]]\n![[c.jpg]]\n![[b.jpg]]");
  assert.equal(moveEmbed(three, 2, 1), "![[a.jpg]]\n![[c.jpg]]\n![[b.jpg]]");
});

test("removeEmbed: -1 or the count leaves the text alone", () => {
  assert.equal(removeEmbed(block, -1), block);
  assert.equal(removeEmbed(block, 3), block);
  assert.equal(removeEmbed(three, -1), three);
  assert.equal(removeEmbed(three, 3), three);
});

test("removeEmbed: the first image of a gallery takes its line and newline with it", () => {
  assert.equal(removeEmbed(three, 0), "![[b.jpg]]\n![[c.jpg]]");
});

test("removeEmbed: the middle and last image of a gallery take their line and one newline with them", () => {
  assert.equal(removeEmbed(three, 1), "![[a.jpg]]\n![[c.jpg]]");
  assert.equal(removeEmbed(three, 2), "![[a.jpg]]\n![[b.jpg]]");
  assert.equal(removeEmbed("![[a.jpg]]", 0), "");
});

test("removeEmbed: the first and last image of a collage take their quote line, the header stays", () => {
  const collage = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]";
  assert.equal(removeEmbed(collage, 0), "> [!collage]\n> ![[b.jpg]]");
  assert.equal(removeEmbed(collage, 1), "> [!collage]\n> ![[a.jpg]]");
  // An image that shares its line leaves the line to the one still on it.
  assert.equal(removeEmbed("> [!collage]\n> ![[a.jpg]] ![[b.jpg]]", 1), "> [!collage]\n> ![[a.jpg]] ");
  assert.equal(removeEmbed("> [!collage]\n> ![[a.jpg]] ![[b.jpg]]", 0), "> [!collage]\n>  ![[b.jpg]]");
});

test("removeEmbed: the first image of a quote with no header line takes its line and newline", () => {
  assert.equal(removeEmbed("> ![[a.jpg]]\n> ![[b.jpg]]", 0), "> ![[b.jpg]]");
});

test("replaceEmbed: -1 or the count leaves the text alone; the first and last index replace", () => {
  assert.equal(replaceEmbed(three, -1, "![[z.jpg]]"), three);
  assert.equal(replaceEmbed(three, 3, "![[z.jpg]]"), three);
  assert.equal(replaceEmbed(three, 0, "![[z.jpg]]"), "![[z.jpg]]\n![[b.jpg]]\n![[c.jpg]]");
  assert.equal(replaceEmbed(three, 2, "![[z.jpg]]"), "![[a.jpg]]\n![[b.jpg]]\n![[z.jpg]]");
});

test("setParamOnEmbed: -1 or the count leaves the text alone; the first and last index are edited", () => {
  assert.equal(setParamOnEmbed(three, -1, "solo", ""), three);
  assert.equal(setParamOnEmbed(three, 3, "solo", ""), three);
  assert.equal(setParamOnEmbed(three, 0, "solo", ""), "![[a.jpg|pw:solo]]\n![[b.jpg]]\n![[c.jpg]]");
  assert.equal(setParamOnEmbed(three, 2, "solo", ""), "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg|pw:solo]]");
});

test("setCaptionOnEmbed: -1 or the count leaves the text alone; the first and last index are edited", () => {
  assert.equal(setCaptionOnEmbed(three, -1, "Hi"), three);
  assert.equal(setCaptionOnEmbed(three, 3, "Hi"), three);
  assert.equal(setCaptionOnEmbed(three, 0, "Hi"), "![[a.jpg|Hi]]\n![[b.jpg]]\n![[c.jpg]]");
  assert.equal(setCaptionOnEmbed(three, 2, "Hi"), "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg|Hi]]");
});

test("insertEmbed: -1 puts the image first, the count appends it, the last index goes before the last", () => {
  assert.equal(insertEmbed(three, -1, "![[z.jpg]]"), "![[z.jpg]]\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]");
  assert.equal(insertEmbed(three, 3, "![[z.jpg]]"), "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n![[z.jpg]]");
  assert.equal(insertEmbed(three, 2, "![[z.jpg]]"), "![[a.jpg]]\n![[b.jpg]]\n![[z.jpg]]\n![[c.jpg]]");
});

test("moveToGap: -1 and the count are out of range for the picture; -1 and count + 1 for the gap", () => {
  assert.equal(moveToGap(-1, 0, 3), null);
  assert.equal(moveToGap(3, 0, 3), null);
  assert.equal(moveToGap(0, -1, 3), null);
  assert.equal(moveToGap(0, 4, 3), null);
  assert.equal(moveToGap(0, 3, 3), 2); // the end gap is in range
  assert.equal(moveToGap(2, 0, 3), 0); // the last picture moves to the front
  assert.equal(moveToGap(2, 3, 3), null); // the gap right after it
});

test("quoteBlockAround: -1 and the line count are out of range; the first and last lines are found", () => {
  const lines = ["> [!collage]", "> ![[a.jpg]]", "text", "> last"];
  assert.equal(quoteBlockAround(lines, -1), null);
  assert.equal(quoteBlockAround(lines, 4), null);
  assert.deepEqual(quoteBlockAround(lines, 0), { start: 0, end: 1 });
  assert.deepEqual(quoteBlockAround(lines, 1), { start: 0, end: 1 });
  assert.deepEqual(quoteBlockAround(lines, 3), { start: 3, end: 3 });
});

test("collageToGallery keeps two pictures on one line together", () => {
  assert.equal(collageToGallery("> [!collage]\n> ![[a.jpg]] ![[b.jpg]]\n> ![[c.jpg]]"), "![[a.jpg]] ![[b.jpg]]\n![[c.jpg]]");
});

test("splitCollage refuses a collage with two pictures on one line, which it could not share out", () => {
  assert.equal(splitCollage("> [!collage]\n> ![[a.jpg]] ![[b.jpg]]\n> ![[c.jpg]]", [1, 2]), null);
  assert.equal(splitCollage("> [!collage]\n> ![[a.jpg]] ![[b.jpg]]\n> ![[c.jpg]]", [1, 1]), null);
});

test("collageToGallery and splitCollage skip a quote line holding only spaces", () => {
  const spaced = "> [!collage]\n> ![[a.jpg]]\n>    \n> ![[b.jpg]]";
  assert.equal(collageToGallery(spaced), "![[a.jpg]]\n![[b.jpg]]");
  assert.equal(splitCollage(spaced, [1, 1]), "> [!collage]\n> ![[a.jpg]]\n\n> [!collage]\n> ![[b.jpg]]");
});

test("galleryToCollage drops lines holding only spaces", () => {
  assert.equal(galleryToCollage("![[a.jpg]]\n   \n![[b.jpg]]"), "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]");
});

test("convertPadding: a line of spaces above a gallery is blank, not text", () => {
  assert.deepEqual(convertPadding("gallery", "   ", undefined), { pre: "", post: "" });
});

test("setEmbedParam leaves text that is not an embed alone", () => {
  assert.equal(setEmbedParam("not an embed", "solo", ""), "not an embed");
});

test("cleanCaption trims the spaces it leaves at either end", () => {
  assert.equal(cleanCaption("  Hi  there \n"), "Hi there");
  assert.equal(cleanCaption("[Hi]"), "Hi");
});

test("setEmbedCaption: blank segments are dropped, and a parameter or width with a space before it is not a caption", () => {
  assert.equal(setEmbedCaption("![[a.jpg| |Old]]", "New"), "![[a.jpg|New]]");
  assert.equal(setEmbedCaption("![[a.jpg|Old| ]]", "New"), "![[a.jpg|New]]");
  assert.equal(setEmbedCaption("![[a.jpg| |pw:solo]]", "New"), "![[a.jpg|New|pw:solo]]");
  assert.equal(setEmbedCaption("![[a.jpg| pw:focus=1,2]]", "New"), "![[a.jpg|New| pw:focus=1,2]]");
  assert.equal(setEmbedCaption("![[a.jpg| 300]]", "New"), "![[a.jpg|New| 300]]");
});

test("a new parameter or float goes before a size, which Obsidian reads only last", () => {
  assert.equal(setEmbedParam("![[a.jpg|Dawn|300]]", "crop", "1:1"), "![[a.jpg|Dawn|pw:crop=1:1|300]]");
  assert.equal(setEmbedParam("![[a.jpg|300x200]]", "focus", "10,20"), "![[a.jpg|pw:focus=10,20|300x200]]");
  assert.equal(setEmbedFloat("![[a.jpg|Dawn|300]]", "left", 40), "![[a.jpg|Dawn|pw:float=left,40|300]]");
  assert.equal(setEmbedParam("![[a.jpg|300|pw:crop=1:1]]", "crop", "16:9"), "![[a.jpg|pw:crop=16:9|300]]");
});

test("convertBlock: the note with its block as the other kind, blank lines added only where it would run into its neighbours (PAT-225)", () => {
  const gallery = "![[a.jpg]]\n![[b.jpg]]", collage = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]";
  const convert = (text: string, line: number) => {
    const lines = text.split("\n");
    return convertBlock(readNote(lines), readBlockLines(readNote(lines), line)!)!.join("\n");
  };
  assert.equal(convert(gallery, 0), collage);
  assert.equal(convert(collage, 0), gallery);
  assert.equal(convert(`Top.\n\n${gallery}\n\nEnd.`, 3), `Top.\n\n${collage}\n\nEnd.`);
  assert.equal(convert(`# Top\n${gallery}\n# End`, 1), `# Top\n${collage}\n\n# End`);
  assert.equal(convert(`> A quote.\n${gallery}`, 1), `> A quote.\n\n${collage}`);
  assert.equal(convert(`Top.\n${collage}\n# End`, 1), `Top.\n\n${gallery}\n\n# End`);
  // A header left inside by joining two collages goes; text would be lost, so nothing is converted.
  assert.equal(convert(`${collage}\n> [!collage]\n> ![[c.jpg]]`, 0), `${gallery}\n![[c.jpg]]`);
  // A picture in either title stays (PAT-239).
  assert.equal(convert("> [!collage] ![[t.jpg]]\n> ![[a.jpg]]\n> [!collage] ![[u.jpg]]\n> ![[b.jpg]]", 0), "![[t.jpg]]\n![[a.jpg]]\n![[u.jpg]]\n![[b.jpg]]");
  const words = `${collage}\n> Words.`.split("\n");
  assert.equal(convertBlock(readNote(words), readBlockLines(readNote(words), 0)!), null);
  const index = readNote(`${gallery}\n\n${gallery}`);
  assert.equal(convertBlock(index, readBlockLines(index, 3)!)!.join("\n"), `${gallery}\n\n${collage}`);
});

test("a broken link leaves the words after it out of every edit of the next picture (PAT-272)", () => {
  const text = "![[a.jpg]]\nA broken link ![[ here\nand a sentence after it\n![[b.jpg]]\n![[c.jpg]]";
  assert.equal(removeEmbed(text, 1), "![[a.jpg]]\nA broken link ![[ here\nand a sentence after it\n![[c.jpg]]");
  assert.equal(swapEmbeds(text, 0, 1), "![[b.jpg]]\nA broken link ![[ here\nand a sentence after it\n![[a.jpg]]\n![[c.jpg]]");
  assert.equal(replaceEmbed(text, 1, "![[n.jpg]]"), "![[a.jpg]]\nA broken link ![[ here\nand a sentence after it\n![[n.jpg]]\n![[c.jpg]]");
  const md = "![broken\nA sentence.\n![b](b.jpg)\n![c](c.jpg)";
  assert.equal(removeEmbed(md, 0), "![broken\nA sentence.\n![c](c.jpg)");
});
