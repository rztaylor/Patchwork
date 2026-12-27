import test from "node:test";
import assert from "node:assert/strict";
import { CROP_PRESETS, cropAspect, cropChoice, formatCrop } from "../src/core/crop.ts";
import { parseParams } from "../src/core/params.ts";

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
