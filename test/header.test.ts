import test from "node:test";
import assert from "node:assert/strict";
import {
  calloutTypeOf, collageHeaderLine, collageTitle, formatCollageHeader, isCollageHeader, mapHeader, onlyQuoteMarkers, parseCalloutType,
  parseCollageHeader, splitHeader, startsWithCollageHeader,
} from "../src/core/header.ts";
import { readBlockLines } from "../src/core/block.ts";
import { headerOverrides, setCollageOverride } from "../src/core/overrides.ts";
import { fitLayoutShape, pinLayout, setTemplateId, withTemplateId } from "../src/core/layoutEdit.ts";
import { widenToCollages } from "../src/core/selection.ts";
import { readNote } from "./read-note.ts";

test("parseCollageHeader: plain, templated, metadata, fold markers and titles", () => {
  assert.deepEqual(parseCollageHeader("> [!collage]"), { prefix: "> [!", type: "collage", templateId: null, meta: "", rest: "]" });
  assert.deepEqual(parseCollageHeader("> [!collage-3b|pw:gap=4]+ My trip"), { prefix: "> [!", type: "collage-3b", templateId: "3b", meta: "pw:gap=4", rest: "]+ My trip" });
  assert.equal(parseCollageHeader("  >  [!collage]- Folded")?.rest, "]- Folded");
  assert.equal(parseCollageHeader("  >  [!collage]- Folded")?.prefix, "  >  [!");
});

test("parseCollageHeader: upper case types are collages, with the id read in lower case", () => {
  const h = parseCollageHeader("> [!COLLAGE-3B|pw:gap=2] Title");
  assert.equal(h?.templateId, "3b");
  assert.equal(h?.type, "COLLAGE-3B");
  assert.equal(parseCollageHeader("> [!Collage]")?.templateId, null);
});

test("parseCollageHeader: a mistyped template id is still a collage", () => {
  assert.equal(parseCollageHeader("> [!collage--3b]")?.templateId, "-3b");
  assert.equal(parseCollageHeader("> [!collage-_x]")?.templateId, "_x");
});

test("onlyQuoteMarkers: quote markers and spaces, any number or none", () => {
  for (const text of ["", "  ", ">", "> ", " > > ", ">>"]) assert.equal(onlyQuoteMarkers(text), true, JSON.stringify(text));
  for (const text of ["> a", "- ", "> ![[a.jpg]]", "a >"]) assert.equal(onlyQuoteMarkers(text), false, JSON.stringify(text));
});

test("parseCollageHeader: other callouts, unclosed headers and plain lines are not collages", () => {
  for (const line of ["> [!note]", "> [!collagex]", "> [!collage", "[!collage]", "> text [!collage]", "![[a.jpg]]", ""]) {
    assert.equal(parseCollageHeader(line), null, line);
    assert.equal(isCollageHeader(line), false, line);
  }
});

test("formatCollageHeader puts an unchanged header back exactly as written", () => {
  for (const line of ["> [!collage]", "> [!COLLAGE-3B|pw:gap=2]- Title", ">[!collage-2a|pw:aspect=1.5]+"]) {
    assert.equal(formatCollageHeader(parseCollageHeader(line)!), line);
  }
});

test("collageHeaderLine writes a new header", () => {
  assert.equal(collageHeaderLine(null), "> [!collage]");
  assert.equal(collageHeaderLine("3b", "pw:gap=2"), "> [!collage-3b|pw:gap=2]");
});

test("calloutTypeOf: any callout's type, or null", () => {
  assert.equal(calloutTypeOf("> [!note] Hello"), "note");
  assert.equal(calloutTypeOf("> [!collage-3b|pw:gap=2]-"), "collage-3b");
  assert.equal(calloutTypeOf("> plain quote"), null);
  assert.equal(parseCalloutType("note"), null);
});

test("startsWithCollageHeader: a header rendered as text inside another collage", () => {
  assert.equal(startsWithCollageHeader("[!collage-3b]"), true);
  assert.equal(startsWithCollageHeader("  [!COLLAGE|pw:gap=2]+ Title\nmore"), true);
  assert.equal(startsWithCollageHeader("[!note]"), false);
  assert.equal(startsWithCollageHeader("Some [!collage] text"), false);
});

test("splitHeader and mapHeader keep the rest, newline included", () => {
  assert.deepEqual(splitHeader("> [!collage]\n> ![[a.jpg]]"), { header: "> [!collage]", rest: "\n> ![[a.jpg]]" });
  assert.deepEqual(splitHeader("> [!collage]"), { header: "> [!collage]", rest: "" });
  assert.equal(mapHeader("a\nb\nc", (h) => h.toUpperCase()), "A\nb\nc");
});

test("every feature agrees on upper case, fold markers, titles and metadata", () => {
  const header = "> [!COLLAGE-3B|pw:gap=2]- My trip";
  const block = [header, "> ![[a.jpg]]", "> ![[b.jpg]]", "> ![[c.jpg]]"];
  assert.equal(readBlockLines(readNote(block), 2)?.templateId, "3b");
  assert.deepEqual(widenToCollages(readNote(block), 2, 2), { from: 0, to: 3 });
  assert.deepEqual(headerOverrides(header), { gap: 2 });
  assert.equal(setCollageOverride(header, "radius", 8), "> [!COLLAGE-3B|pw:gap=2 pw:radius=8]- My trip");
  assert.equal(setTemplateId(header, null), "> [!collage|pw:gap=2]- My trip");
  assert.equal(withTemplateId(block.join("\n"), "3a").split("\n")[0], "> [!collage-3a|pw:gap=2]- My trip");
  assert.equal(fitLayoutShape(block.join("\n"), 1.5, 1).split("\n")[0], "> [!COLLAGE-3B|pw:gap=2 pw:aspect=1.5]- My trip");
  // pinLayout only locks an Auto collage.
  assert.equal(pinLayout(block.join("\n"), "3a", 1.5), block.join("\n"));
  assert.equal(pinLayout("> [!Collage]+\n> ![[a.jpg]]", "1a", 1.5), "> [!collage-1a|pw:aspect=1.5]+\n> ![[a.jpg]]");
});

test("collageTitle: the words after the header's bracket and fold marker", () => {
  assert.equal(collageTitle("> [!collage] My title"), "My title");
  assert.equal(collageTitle("> [!collage-3b|pw:gap=4]- Trip "), "Trip");
  assert.equal(collageTitle("> [!collage]"), "");
  assert.equal(collageTitle("> [!collage|pw:gap=4]+ "), "");
  // A title may start with what looks like a second fold marker: only the first is one.
  assert.equal(collageTitle("> [!collage]+- x"), "- x");
  assert.equal(collageTitle("> [!note] Not a collage"), "");
  assert.equal(collageTitle("> ![[a.png]]"), "");
});

test("parseCalloutType", () => {
  assert.deepEqual(parseCalloutType("collage"), { templateId: null });
  assert.deepEqual(parseCalloutType("Collage-3B"), { templateId: "3b" });
  assert.equal(parseCalloutType("note"), null);
  assert.equal(parseCalloutType("collages"), null);
});
