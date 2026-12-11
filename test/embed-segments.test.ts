import test from "node:test";
import assert from "node:assert/strict";
import { addBeforeSize, FLOAT_WIDTH_RANGE, floatParts, floatWidthOf, isParam, isSize, isText, mapSegments, readSegment, segmentsOf } from "../src/core/embedSegments.ts";
import { setEmbedCaption } from "../src/core/embedEdit.ts";
import { parseParams } from "../src/core/params.ts";
import { SETTING_RANGES } from "../src/core/settings.ts";

test("readSegment: settings, sizes, text and blanks", () => {
  assert.deepEqual(readSegment(" pw:Focus=30,20 "), { kind: "param", key: "focus", value: "30,20" });
  assert.deepEqual(readSegment("pw:solo"), { kind: "param", key: "solo", value: undefined });
  assert.deepEqual(readSegment("pw:caption= Hi "), { kind: "param", key: "caption", value: "Hi" });
  assert.deepEqual(readSegment("300"), { kind: "size", width: 300, height: undefined });
  assert.deepEqual(readSegment(" 300x200 "), { kind: "size", width: 300, height: 200 });
  assert.deepEqual(readSegment("300 px"), { kind: "text", text: "300 px" });
  assert.deepEqual(readSegment("x300"), { kind: "text", text: "x300" });
  assert.deepEqual(readSegment(" A caption "), { kind: "text", text: "A caption" });
  assert.deepEqual(readSegment("   "), { kind: "empty" });
  assert.deepEqual(readSegment(""), { kind: "empty" });
});

test("a malformed pw: segment is a setting to ignore, never a caption, for the reader and the writer alike", () => {
  for (const seg of ["pw:", "pw:9", "pw: hello", "PW:two words"]) {
    assert.deepEqual(readSegment(seg), { kind: "param", key: "", value: undefined }, seg);
    assert.equal(isText(seg), false);
    assert.equal(parseParams([seg]).caption, undefined);
    // Setting a caption keeps it, and does not take it for the old caption.
    assert.equal(setEmbedCaption(`![[a.jpg|${seg}]]`, "Hi"), `![[a.jpg|Hi|${seg}]]`);
  }
});

test("a caption that reads as a setting or a size is written as pw:caption, and read back", () => {
  for (const caption of ["300", "300x200", "pw:solo", "pw:"]) {
    const embed = setEmbedCaption("![[a.jpg]]", caption);
    assert.equal(embed, `![[a.jpg|pw:caption=${caption}]]`);
    assert.equal(parseParams(segmentsOf(embed)).caption, caption);
  }
});

test("isParam, isSize, isText", () => {
  assert.equal(isParam("pw:FLOAT=left", "float"), true);
  assert.equal(isParam("pw:floaty", "float"), false);
  assert.equal(isParam("float", "float"), false);
  assert.equal(isSize("300"), true);
  assert.equal(isSize("pw:300"), false);
  assert.equal(isText("cap"), true);
  assert.equal(isText(" "), false);
});

test("addBeforeSize keeps a size last", () => {
  assert.deepEqual(addBeforeSize([], "pw:solo"), ["pw:solo"]);
  assert.deepEqual(addBeforeSize(["cap"], "pw:solo"), ["cap", "pw:solo"]);
  assert.deepEqual(addBeforeSize(["cap", "300"], "pw:solo"), ["cap", "pw:solo", "300"]);
  assert.deepEqual(addBeforeSize(["300", "cap"], "pw:solo"), ["300", "cap", "pw:solo"]);
});

test("floatParts and floatWidthOf", () => {
  assert.deepEqual(floatParts("right"), { side: "right", width: "" });
  assert.deepEqual(floatParts(" Right , 35% ,x"), { side: "Right", width: " 35% " });
  assert.deepEqual(floatParts(""), { side: "", width: "" });
  assert.equal(floatWidthOf(" 35% "), 35);
  assert.equal(floatWidthOf("33.5"), 33.5);
  assert.equal(floatWidthOf(""), null);
  assert.equal(floatWidthOf("wide"), null);
  assert.equal(floatWidthOf("-3"), null);
});

test("the float width range is the one the settings use", () => {
  assert.deepEqual(SETTING_RANGES.floatWidth.slice(0, 2), [...FLOAT_WIDTH_RANGE]);
  assert.equal(parseParams(["pw:float=left,5"]).floatWidth, FLOAT_WIDTH_RANGE[0]);
  assert.equal(parseParams(["pw:float=left,95"]).floatWidth, FLOAT_WIDTH_RANGE[1]);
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
