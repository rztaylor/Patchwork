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
  assert.equal(s.rowHeight, DEFAULT_SETTINGS.rowHeight);
});

test("numbers are clamped to their range and rounded to their step", () => {
  assert.equal(sanitizeSettings({ rowHeight: 9999 }).rowHeight, SETTING_RANGES.rowHeight[1]);
  assert.equal(sanitizeSettings({ rowHeight: 0 }).rowHeight, SETTING_RANGES.rowHeight[0]);
  assert.equal(sanitizeSettings({ rowHeight: 1.34 }).rowHeight, 1.3);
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
