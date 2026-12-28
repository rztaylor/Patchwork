import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, SETTING_RANGES, galleryRowSettings, sanitizeSettings, type PatchworkSettings } from "../src/core/settings.ts";
import { NOTE_GALLERY_KEYS } from "../src/core/noteSettings.ts";

test("every setting's default value", () => {
  // A changed default changes every vault that never touched the setting: update this list on purpose only.
  assert.deepEqual(DEFAULT_SETTINGS, {
    settingsVersion: 2,
    enabled: true,
    sameLine: true,
    maxPerRow: 4,
    rowHeight: 240,
    gap: 8,
    radius: 8,
    frame: "none",
    frameColor: "auto",
    collageGap: 8,
    collageRadius: 8,
    collageFrame: "none",
    collageFrameColor: "auto",
    lightbox: true,
    collageHeight: 1,
    captionFont: "interface",
    captionFontCustom: "",
    captionSize: 1,
    captionBackground: "none",
    captionColor: "#ffffff",
    captionBgColor: "#000000",
    captionBgOpacity: 55,
    floatWidth: 40,
    pictureButton: true,
    limitHeight: false,
    maxHeight: 500,
    galleryCaptions: "lightbox",
    collageCaptions: "lightbox",
    singleCaptions: "under",
    noteCaptionSize: 1,
    trayOrder: "modified-new",
  });
});

test("the image list's order is kept when valid, and is newest change first otherwise (PAT-203)", () => {
  assert.equal(sanitizeSettings({ trayOrder: "created-old" }).trayOrder, "created-old");
  assert.equal(sanitizeSettings({ trayOrder: "by size" }).trayOrder, "modified-new");
  assert.equal(sanitizeSettings({ trayOrder: 3 }).trayOrder, "modified-new");
  assert.equal(sanitizeSettings({}).trayOrder, "modified-new");
});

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
  assert.equal(s.maxPerRow, DEFAULT_SETTINGS.maxPerRow);
});

test("numbers are clamped to their range and rounded to their step", () => {
  assert.equal(sanitizeSettings({ maxPerRow: 9999 }).maxPerRow, SETTING_RANGES.maxPerRow[1]);
  assert.equal(sanitizeSettings({ maxPerRow: 0 }).maxPerRow, SETTING_RANGES.maxPerRow[0]);
  assert.equal(sanitizeSettings({ collageHeight: 1.34 }).collageHeight, 1.3);
  assert.equal(sanitizeSettings({ collageHeight: 2 }).collageHeight, 1.5); // older settings allowed up to 2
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

test("caption choices outside their list fall back to the default", () => {
  const s = sanitizeSettings({ captionFont: "comic", captionBackground: "stripes" });
  assert.equal(s.captionFont, DEFAULT_SETTINGS.captionFont);
  assert.equal(s.captionBackground, DEFAULT_SETTINGS.captionBackground);
  const t = sanitizeSettings({ captionFont: "custom", captionBackground: "band" });
  assert.equal(t.captionFont, "custom");
  assert.equal(t.captionBackground, "band");
});

test("caption colours must be #rrggbb; they are kept in lower case", () => {
  assert.equal(sanitizeSettings({ captionColor: "#FFCC00" }).captionColor, "#ffcc00");
  assert.equal(sanitizeSettings({ captionColor: "red" }).captionColor, DEFAULT_SETTINGS.captionColor);
  assert.equal(sanitizeSettings({ captionBgColor: "#fff" }).captionBgColor, DEFAULT_SETTINGS.captionBgColor);
  assert.equal(sanitizeSettings({ captionBgColor: "#123456; color: red" }).captionBgColor, DEFAULT_SETTINGS.captionBgColor);
});

test("a custom font name keeps only characters a font name needs", () => {
  assert.equal(sanitizeSettings({ captionFontCustom: "  'Source Serif 4', Georgia  " }).captionFontCustom, "'Source Serif 4', Georgia");
  assert.equal(sanitizeSettings({ captionFontCustom: "Arial; } body { display: none" }).captionFontCustom, "Arial body display none");
  assert.equal(sanitizeSettings({ captionFontCustom: 42 }).captionFontCustom, "");
  assert.equal(sanitizeSettings({ captionFontCustom: "x".repeat(500) }).captionFontCustom.length, 100);
});

test("a custom font name is trimmed before it is cut to 100 characters, and again after", () => {
  // Leading spaces do not use up the 100 characters.
  assert.equal(sanitizeSettings({ captionFontCustom: "   " + "a".repeat(100) }).captionFontCustom, "a".repeat(100));
  // A cut that ends on a space leaves no trailing space.
  assert.equal(sanitizeSettings({ captionFontCustom: "a".repeat(99) + " bcd" }).captionFontCustom, "a".repeat(99));
});

test("caption size and background opacity are clamped to their ranges", () => {
  assert.equal(sanitizeSettings({ captionSize: 9 }).captionSize, SETTING_RANGES.captionSize[1]);
  assert.equal(sanitizeSettings({ captionSize: 0.1 }).captionSize, SETTING_RANGES.captionSize[0]);
  assert.equal(sanitizeSettings({ captionBgOpacity: 150 }).captionBgOpacity, 100);
  assert.equal(sanitizeSettings({ captionBgOpacity: 33 }).captionBgOpacity, 35);
});

test("galleries and collages start with the same 8px gap and corners, and captions in notes at 1", () => {
  assert.equal(DEFAULT_SETTINGS.gap, 8);
  assert.equal(DEFAULT_SETTINGS.radius, 8);
  assert.equal(DEFAULT_SETTINGS.collageGap, DEFAULT_SETTINGS.gap);
  assert.equal(DEFAULT_SETTINGS.collageRadius, DEFAULT_SETTINGS.radius);
  assert.equal(DEFAULT_SETTINGS.noteCaptionSize, 1);
});

test("saved gap, corners and caption size are kept when the defaults change", () => {
  const s = sanitizeSettings({ gap: 6, radius: 4, collageGap: 4, collageRadius: 6, noteCaptionSize: 0.9 });
  assert.deepEqual([s.gap, s.radius, s.collageGap, s.collageRadius, s.noteCaptionSize], [6, 4, 4, 6, 0.9]);
});

test("the height limit for single pictures is off by default and clamped to its range in pixels", () => {
  assert.equal(DEFAULT_SETTINGS.limitHeight, false);
  assert.equal(DEFAULT_SETTINGS.maxHeight, 500);
  assert.equal(sanitizeSettings({ limitHeight: true }).limitHeight, true);
  assert.equal(sanitizeSettings({ limitHeight: "yes" }).limitHeight, false);
  assert.equal(sanitizeSettings({ maxHeight: 50 }).maxHeight, SETTING_RANGES.maxHeight[0]);
  assert.equal(sanitizeSettings({ maxHeight: 99999 }).maxHeight, SETTING_RANGES.maxHeight[1]);
  assert.equal(sanitizeSettings({ maxHeight: 612 }).maxHeight, 620);
  assert.equal(sanitizeSettings({ maxHeight: "tall" }).maxHeight, 500);
});

test("gallery row height defaults to 240 pixels and is clamped to 120 to 480 in steps of 20", () => {
  assert.equal(DEFAULT_SETTINGS.rowHeight, 240);
  assert.deepEqual(SETTING_RANGES.rowHeight, [120, 480, 20]);
  assert.equal(sanitizeSettings({ rowHeight: 10 }).rowHeight, 120);
  assert.equal(sanitizeSettings({ rowHeight: 1000 }).rowHeight, 480);
  assert.equal(sanitizeSettings({ rowHeight: 255 }).rowHeight, 260);
  assert.equal(sanitizeSettings({ rowHeight: "tall" }).rowHeight, 240);
  assert.equal(sanitizeSettings({ gap: 3 }).rowHeight, 240);
});

test("settings saved before version 2 get same-line galleries turned on once", () => {
  // A 1.0.x save, with the old default.
  const migrated = sanitizeSettings({ enabled: true, sameLine: false, gap: 10 });
  assert.equal(migrated.sameLine, true);
  assert.equal(migrated.gap, 10);
  assert.equal(migrated.settingsVersion, 2);
  // Turned off after the update: saved with version 2, so it stays off.
  assert.equal(sanitizeSettings({ ...migrated, sameLine: false }).sameLine, false);
  // A version from a later build is kept to its own values.
  assert.equal(sanitizeSettings({ settingsVersion: 3, sameLine: false }).sameLine, false);
  // A junk version counts as an old save.
  assert.equal(sanitizeSettings({ settingsVersion: "2", sameLine: false }).sameLine, true);
});

test("a gallery's own settings: every one its rows are drawn from, and no other", () => {
  const own = galleryRowSettings({ ...DEFAULT_SETTINGS, gap: 3, radius: 5, rowHeight: 200, maxPerRow: 6, frame: "thick", frameColor: "white", galleryCaptions: "under" });
  assert.deepEqual(own, { maxPerRow: 6, rowHeight: 200, gap: 3, radius: 5, frame: "thick", frameColor: "white", galleryCaptions: "under" });
});

test("a gallery's own settings are the same text whatever else changes, so a redraw key made from them holds", () => {
  const a = galleryRowSettings(DEFAULT_SETTINGS);
  const other: PatchworkSettings = { ...DEFAULT_SETTINGS, collageGap: 20, lightbox: false, sameLine: false, trayOrder: "name-az" };
  const b = galleryRowSettings(other);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.notEqual(JSON.stringify(a), JSON.stringify(galleryRowSettings({ ...DEFAULT_SETTINGS, gap: DEFAULT_SETTINGS.gap + 1 })));
});

test("everything a note can set for its galleries is one of a gallery's own settings", () => {
  const own = Object.keys(galleryRowSettings(DEFAULT_SETTINGS));
  for (const key of NOTE_GALLERY_KEYS) assert.ok(own.includes(key), key);
});
