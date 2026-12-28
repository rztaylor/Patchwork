import test from "node:test";
import assert from "node:assert/strict";
import { addressOutsideVault, drawableEmbed, findEmbedSpans, hasInvertFlag, isImageTarget, mapSegments, linkPath, matchEmbedAt, parseImageLine, segmentsOf, targetFile } from "../src/core/embed.ts";
import { shownCaption } from "../src/core/caption.ts";
import { findImageRuns } from "../src/core/galleryRuns.ts";
import { pictureName } from "../src/core/keyboard.ts";
import { parseParams } from "../src/core/params.ts";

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

test("an angle bracket on one side only is part of a markdown image's target", () => {
  assert.equal(parseImageLine("![x](<a.jpg)")?.[0].target, "<a.jpg");
  assert.equal(parseImageLine("![x](a.jpg>)"), null); // "a.jpg>" is not an image name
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

test("a markdown image whose name has brackets is recognised", () => {
  assert.equal(parseImageLine("![](photo%20(1).jpg)")?.[0].target, "photo%20(1).jpg");
  assert.equal(findEmbedSpans("![a](x(2).png) tail)")[0].text, "![a](x(2).png)");
});

test("segmentsOf and mapSegments: unchanged segments print byte-identical", () => {
  const embeds = [
    "![[a.jpg]]", "![[a.jpg|]]", "![[a.jpg||cap| pw:solo |300]]", "![[Folder/a b.jpg#head|cap]]",
    "![](a.png)", "![cap| pw:focus=1,2 ](a.png)", '![cap](<a b.png> "Title")', "![a](b(c).png)",
  ];
  for (const e of embeds) assert.equal(mapSegments(e, (s) => s), e);
  assert.deepEqual(segmentsOf("![[a.jpg]]"), []);
  assert.deepEqual(segmentsOf("![[a.jpg|]]"), [""]);
  assert.deepEqual(segmentsOf("![[a.jpg|cap| pw:solo ]]"), ["cap", " pw:solo "]);
  assert.deepEqual(segmentsOf("![cap|300](a.png)"), ["cap", "300"]);
  assert.deepEqual(segmentsOf("![](a.png)"), []);
  assert.deepEqual(segmentsOf("not an embed"), []);
  // Segments removed from a wikilink leave no bar behind; a markdown embed keeps its brackets.
  assert.equal(mapSegments("![[a.jpg|cap]]", () => []), "![[a.jpg]]");
  assert.equal(mapSegments("![cap](a.png)", () => []), "![](a.png)");
  assert.equal(mapSegments("![[a.jpg", () => ["x"]), "![[a.jpg");
});

test("reading a picture and rewriting it take the same settings from its link (PAT-233)", () => {
  const settings = ["", "cap", "cap|300", "pw:focus=30,20|pw:solo", " |cap| pw:crop=16:9 |300x200"];
  const targets = ["a.jpg", "Folder/a b.png#invert", "a^b.jpg", "a?b.jpg", "https://example.com/a.png?w=300", "a (1).webp", "a.jpg#^x"];
  const links = targets.flatMap((t) => settings.flatMap((s) => [
    `![[${t}${s && "|"}${s}]]`, `![${s}](${t.replace(/ /g, "%20")})`, `![${s}](<${t}>)`, `![${s}]( ${t.replace(/ /g, "%20")} "Title (1)" )`,
  ]));
  let read = 0;
  for (const link of links) {
    // In running text, so the end of the link is found, not given.
    const [span] = findEmbedSpans(`See ${link}) "x" ]] and |`);
    assert.ok(span, link);
    read++;
    assert.equal(span.text, link);
    assert.deepEqual(parseParams(segmentsOf(link)), span.embed.params, link);
    const changed = findEmbedSpans(mapSegments(link, (all) => [...all, "pw:captions"]))[0].embed;
    assert.deepEqual(changed, { ...span.embed, params: { ...span.embed.params, captions: true } }, link);
  }
  assert.equal(read, 140);
});

test("a whole markdown embed keeps settings even with an address that is not recognised in a note (PAT-233)", () => {
  // Obsidian writes a name's brackets as they are; only one level of them is recognised in running text.
  for (const link of ["![](a((1)).jpg)", "![](a%20(1.jpg)", "![](a b.jpg)", "![]()"]) {
    assert.deepEqual(findEmbedSpans(link), [], link);
    assert.equal(mapSegments(link, () => ["cap", "300"]), link.replace("![]", "![cap|300]"));
    assert.deepEqual(segmentsOf(link.replace("![]", "![cap|300]")), ["cap", "300"]);
  }
  assert.equal(mapSegments("![](a.jpg) and more", () => ["cap"]), "![](a.jpg) and more");
  assert.equal(mapSegments("![[a.jpg]] and more", () => ["cap"]), "![[a.jpg]] and more");
});

test("a file name may hold ^ and ?, a web address may have a query, and # ends both (PAT-246)", () => {
  for (const [link, path] of [
    ["a^b.jpg", "a^b.jpg"], ["a?b.jpg", "a?b.jpg"], ["what?/f^o/a.jpg", "what?/f^o/a.jpg"],
    ["a^b?c.jpg#invert", "a^b?c.jpg"], ["a.jpg#^block", "a.jpg"], ["a.jpg#Heading?#invert", "a.jpg"],
    ["https://example.com/a^b.png?w=300&v=1.2#top", "https://example.com/a^b.png"], ["HTTP://example.com/a.png?w=300", "HTTP://example.com/a.png"],
    ["app://local/vault/a%5Eb.png?1712", "app://local/vault/a%5Eb.png"],
  ]) {
    assert.equal(linkPath(link), path);
    assert.equal(isImageTarget(link), true, link);
  }
  // The name of the file decides, not a mark or an extension elsewhere in the link.
  for (const link of ["a#b.png", "a.png^x", "a.png?x", "a^b", "a?b.md", "https://example.com/get?file=a.png", "https://example.com/page#a.png"]) {
    assert.equal(isImageTarget(link), false, link);
  }
});

test("pictures with ^ or ? in the name form a gallery, with both kinds of link (PAT-246)", () => {
  for (const [a, b] of [["w^x.jpg", "w^y.jpg"], ["w?x.jpg", "w?y.jpg"], ["w^x.jpg#invert", "w?y.jpg#^b"], ["https://example.com/a.png?w=300", "https://example.com/b.png?w=300"]]) {
    for (const lines of [[`![[${a}]]`, `![[${b}]]`], [`![](${a})`, `![](${b})`], [`![](<${a}>)`, `![cap|300](${b} "Title")`]]) {
      const [run] = findImageRuns(lines);
      assert.deepEqual(run?.embeds.map((e) => e.target), [a, b], lines.join());
    }
  }
});

test("which file a link names, and what the picture is called, with ^ or ? in the name (PAT-233, PAT-246)", () => {
  assert.equal(targetFile("a?b.png"), "a?b.png");
  assert.equal(targetFile("a^b.png#invert"), "a^b.png");
  // The query stays: two addresses that differ only there are two pictures.
  assert.equal(targetFile("https://example.com/a.png?w=300"), "https://example.com/a.png?w=300");
  assert.equal(pictureName(null, "app://local/vault/a%5Eb.png?1712"), "a^b.png");
  assert.equal(pictureName(null, "img/a^b.png#invert"), "a^b.png");
  assert.equal(pictureName(null, "img/what?/a?b.png#invert"), "a?b.png");
  // The name Obsidian puts in a picture's alt text is not a caption.
  for (const name of ["a^b.png", "a?b.png", "a.png#invert"]) assert.equal(shownCaption(name), undefined, name);
  assert.equal(shownCaption("Who is this?"), "Who is this?");
});

test("drawableEmbed: uneven or nested brackets in a markdown link are encoded, and read back (PAT-247)", () => {
  for (const [name, address] of [
    ["a((1)).jpg", "a%28%281%29%29.jpg"], ["b(1.jpg", "b%281.jpg"], ["c)1.jpg", "c%291.jpg"], [")d(.jpg", "%29d%28.jpg"],
    ["Trip (2026 (May))/e ((2)) f(3).jpg", "Trip%20%282026%20%28May%29%29/e%20%28%282%29%29%20f%283%29.jpg"],
    ["w^x?((1.jpg", "w^x?%28%281.jpg"],
    // A lone % would keep the brackets from being decoded.
    ["100%((.jpg", "100%25%28%28.jpg"],
  ]) {
    // As Obsidian writes it: only spaces are encoded.
    const written = drawableEmbed(`![](${name.replace(/ /g, "%20")})`);
    assert.equal(written, `![](${address})`);
    assert.equal(drawableEmbed(written), written);
    const [span] = findEmbedSpans(`See ${written}) and`);
    assert.equal(span?.text, written);
    assert.equal(targetFile(span.embed.target), name);
    assert.equal(pictureName(null, span.embed.target), name.split("/").pop());
    const settled = mapSegments(written, () => ["cap", "pw:solo", "300"]);
    assert.equal(settled, `![cap|pw:solo|300](${address})`);
    assert.equal(parseImageLine(settled)?.[0].params.caption, "cap");
  }
});

test("drawableEmbed: every other link stays as Obsidian writes it (PAT-247)", () => {
  for (const link of ["![[a((1)).jpg]]", "![[b(1.jpg|cap (x]]", "![](a.jpg)", "![](photo%20(1).jpg)", "![](a(1)(2).jpg)", "![](a().jpg)", "![](100%.jpg)", "![cap (((](a.jpg)", "![](w^x?.jpg)", "not an embed (("]) {
    assert.equal(drawableEmbed(link), link);
  }
});

test("addressOutsideVault: a picture from the web, or a file elsewhere on the computer, loads from its own address (PAT-259)", () => {
  const load = (link: string) => addressOutsideVault(findEmbedSpans(link)[0].embed, "app://id/");
  for (const address of ["https://example.com/a.jpg", "https://example.com/a.jpg?w=300&v=1.2#top", "HTTP://example.com/a.jpg"]) {
    assert.equal(load(`![](${address})`), address);
    assert.equal(load(`![Caption|300](${address} "Title")`), address);
  }
  // Obsidian loads any other file of the computer through an address of its own.
  assert.equal(load("![](file:///Users/me/a%20b.jpg)"), "app://id/Users/me/a%20b.jpg");
  // A path in the vault, found or not.
  for (const link of ["![](a.jpg)", "![](img/what?/https.jpg)", "![[a.jpg]]", "![](//example.com/a.jpg)"]) assert.equal(load(link), null, link);
  // Obsidian reads a wikilink as a path in the vault, whatever is in it.
  assert.equal(load("![[https://example.com/a.jpg]]"), null);
});

test("hasInvertFlag: Obsidian inverts a file marked #invert, not a picture from the web (PAT-259)", () => {
  assert.equal(hasInvertFlag("img/a.jpg#invert"), true);
  assert.equal(hasInvertFlag("https://example.com/a.jpg#invert"), false);
});

test("an embed never goes on past the end of its line: a whole block has the pictures its lines have (PAT-272)", () => {
  const pieces = ["![[a.jpg]]", "![[", "![[ here", "![c](", "![", "![[b.jpg|", "words", "|cap]]", "](a.jpg)", "![x](a.jpg \"t", "\")", "![x](<a", "b.jpg>)", "![x](", "a.jpg)", "", "> ![[d.jpg|One]] ![e](f.png)", "[x"];
  for (const a of pieces) for (const b of pieces) for (const c of pieces) {
    const block = `${a}\n${b}\n${c}\n![[z.jpg]]`;
    const byLine = block.split("\n").flatMap((line) => findEmbedSpans(line).map((s) => s.text));
    assert.deepEqual(findEmbedSpans(block).map((s) => s.text), byLine, JSON.stringify(block));
  }
});
