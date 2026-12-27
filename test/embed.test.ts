import test from "node:test";
import assert from "node:assert/strict";
import { cutEnding, findEmbedSpans, hasInvertFlag, isImageTarget, mapSegments, matchEmbedAt, parseImageLine, segmentsOf, targetFile } from "../src/core/embed.ts";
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
  const targets = ["a.jpg", "Folder/a b.png#invert", "a^b.jpg", "a.png?w=300", "a (1).webp", "a.jpg^x"];
  const links = targets.flatMap((t) => settings.flatMap((s) => [
    `![[${t}${s && "|"}${s}]]`, `![${s}](${t.replace(/ /g, "%20")})`, `![${s}](<${t}>)`, `![${s}]( ${t.replace(/ /g, "%20")} "Title (1)" )`,
  ]));
  let read = 0;
  for (const link of links) {
    // In running text, so the end of the link is found, not given.
    const [span] = findEmbedSpans(`See ${link}) "x" ]] and |`);
    if (!span) { assert.ok(link.includes("a^b"), link); continue; }
    read++;
    assert.equal(span.text, link);
    assert.deepEqual(parseParams(segmentsOf(link)), span.embed.params, link);
    const changed = findEmbedSpans(mapSegments(link, (all) => [...all, "pw:captions"]))[0].embed;
    assert.deepEqual(changed, { ...span.embed, params: { ...span.embed.params, captions: true } }, link);
  }
  assert.equal(read, 100);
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

test("cutEnding: what ends a link depends on what it is read for (PAT-233)", () => {
  assert.deepEqual((["picture", "file", "address"] as const).map((use) => cutEnding("a^b?c#d", use)), ["a", "a^b?c", "a^b"]);
  // Is it a picture? A query does not hide the extension. A name with ^ or ? in it is missed, though Obsidian shows it (PAT-246).
  assert.equal(isImageTarget("https://example.com/a.png?w=300"), true);
  assert.equal(isImageTarget("a.png^x"), true);
  for (const name of ["a^b.png", "a?b.png", "a#b.png"]) assert.equal(isImageTarget(name), false, name);
  // Which file? Only # ends a link in Obsidian; ? and ^ can be in a file's name.
  assert.equal(targetFile("a.png?w=300"), "a.png?w=300");
  assert.equal(targetFile("a.png^x#invert"), "a.png^x");
  // What is it called? Without the query of a drawn picture's address; ^ is part of the name.
  assert.equal(pictureName(null, "app://local/vault/a%5Eb.png?1712"), "a^b.png");
  assert.equal(pictureName(null, "img/a^b.png#invert"), "a^b.png");
});
