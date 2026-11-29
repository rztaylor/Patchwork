import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, SETTING_RANGES, sanitizeSettings } from "../src/core/settings.ts";

test("nothing or junk gives the defaults", () => {
  assert.deepEqual(sanitizeSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings("nope"), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings([1, 2]), DEFAULT_SETTINGS);
});

test("valid values are kept; partial saves fill in the rest", () => {
  const s = sanitizeSettings({ gap: 10, lightbox: false });
  assert.equal(s.gap, 10);
  assert.equal(s.lightbox, false);
  assert.equal(s.targetHeight, DEFAULT_SETTINGS.targetHeight);
});

test("numbers are clamped to their range and rounded to their step", () => {
  assert.equal(sanitizeSettings({ targetHeight: 9999 }).targetHeight, SETTING_RANGES.targetHeight[1]);
  assert.equal(sanitizeSettings({ targetHeight: 1 }).targetHeight, SETTING_RANGES.targetHeight[0]);
  assert.equal(sanitizeSettings({ targetHeight: 243 }).targetHeight, 240);
  assert.equal(sanitizeSettings({ maxPerRow: 3.6 }).maxPerRow, 4);
  assert.equal(sanitizeSettings({ gap: -5 }).gap, 0);
});

test("wrong types fall back to the default for that key only", () => {
  const s = sanitizeSettings({ gap: "wide", radius: NaN, enabled: "yes", maxPerRow: 5 });
  assert.equal(s.gap, DEFAULT_SETTINGS.gap);
  assert.equal(s.radius, DEFAULT_SETTINGS.radius);
  assert.equal(s.enabled, DEFAULT_SETTINGS.enabled);
  assert.equal(s.maxPerRow, 5);
});

test("unknown keys are dropped", () => {
  const s = sanitizeSettings({ gap: 8, somethingNew: 1 }) as unknown as Record<string, unknown>;
  assert.equal("somethingNew" in s, false);
});

test("defaults are inside their own ranges", () => {
  assert.deepEqual(sanitizeSettings(DEFAULT_SETTINGS), DEFAULT_SETTINGS);
});
