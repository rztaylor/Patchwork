import test from "node:test";
import assert from "node:assert/strict";
import { buildCollageBlock, ensureEmbed, padBlock } from "../src/core/collage.ts";
import { parseImageLine } from "../src/core/params.ts";
import { parseCalloutType } from "../src/core/header.ts";

test("ensureEmbed adds the bang once", () => {
  assert.equal(ensureEmbed("[[a.jpg]]"), "![[a.jpg]]");
  assert.equal(ensureEmbed("![[a.jpg]]"), "![[a.jpg]]");
  assert.equal(ensureEmbed("[alt](a.jpg)"), "![alt](a.jpg)");
});

test("buildCollageBlock: explicit template", () => {
  assert.equal(
    buildCollageBlock("3b", ["![[a.jpg]]", "[[b.jpg]]", "![[c.jpg]]"]),
    "> [!collage-3b]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]",
  );
});

test("buildCollageBlock: null or invalid id means auto", () => {
  assert.equal(buildCollageBlock(null, ["![[a.jpg]]"]).split("\n")[0], "> [!collage]");
  assert.equal(buildCollageBlock("Bad Id!", ["![[a.jpg]]"]).split("\n")[0], "> [!collage]");
});

test("the block we write is read back by the parsers", () => {
  const lines = buildCollageBlock("5e", ["![[a.jpg]]", "![b](img/b.png)", "![[c.jpg|pw:focus=10,20]]"]).split("\n");
  assert.deepEqual(parseCalloutType(lines[0].replace(/^> \[!/, "").replace(/\]$/, "")), { templateId: "5e" });
  const embeds = lines.slice(1).map((l) => parseImageLine(l.replace(/^> /, "")));
  assert.ok(embeds.every((e) => e && e.length === 1));
  assert.deepEqual(embeds[2]![0].params.focus, { x: 10, y: 20 });
});

test("padBlock adds blank lines only next to text", () => {
  assert.equal(padBlock("X", "", ""), "X");
  assert.equal(padBlock("X", "some text", ""), "\n\nX");
  assert.equal(padBlock("X", "", "tail"), "X\n\n");
  assert.equal(padBlock("X", "a", "b"), "\n\nX\n\n");
  assert.equal(padBlock("X", "   ", "  "), "X");
});

test("padBlock: an empty cursor line directly under or above text still gets a blank line", () => {
  assert.equal(padBlock("X", "", "", "After the collage.", undefined), "\nX");
  assert.equal(padBlock("X", "", "", undefined, "Next line"), "X\n");
  assert.equal(padBlock("X", "", "", "", ""), "X"); // already surrounded by blank lines
  assert.equal(padBlock("X", "", "", "text", "text"), "\nX\n");
});
