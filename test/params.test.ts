import test from "node:test";
import assert from "node:assert/strict";
import { parseAlt, parseParams } from "../src/core/params.ts";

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

test("parseParams: spaces after = and around a float side are ignored", () => {
  assert.equal(parseParams(["pw:caption= Hi"]).caption, "Hi");
  assert.equal(parseParams(["pw:float=left ,30"]).float, "left");
  assert.equal(parseParams(["pw:float=left ,30"]).floatWidth, 30);
});

test("parseParams: a crop with a zero side is ignored", () => {
  assert.equal(parseParams(["pw:crop=1:0"]).crop, undefined);
  assert.equal(parseParams(["pw:crop=0:1"]).crop, undefined);
});
