// Each family of setting is described in one table. These tests go through every row of each, so a
// setting added without what it needs to be kept, read or written fails here by name.
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, SETTING_RANGES, SETTING_SPECS, SETTINGS_VERSION, sanitizeSettings, type PatchworkSettings } from "../src/core/settings.ts";
import { SETTING_SECTIONS } from "../src/core/settingsCatalog.ts";
import { applyNoteGalleryChange, NOTE_GALLERY_KEYS, noteGalleryOverrides, type NoteGalleryOverrides } from "../src/core/noteSettings.ts";
import { formatCollageMetadata, headerOverrides, parseCollageMetadata, setCollageChoice, setCollageOverride, setHeaderAspect, type CollageOverrides } from "../src/core/overrides.ts";

type Key = keyof PatchworkSettings;
const KEYS = Object.keys(DEFAULT_SETTINGS) as Key[];

/** A value the setting may hold that is not its default, as it would be saved. */
function otherValue(key: Key): unknown {
  const spec = SETTING_SPECS[key];
  switch (spec.kind) {
    case "version": return SETTINGS_VERSION;
    case "toggle": return !spec.default;
    case "number": { const [lo, hi]: readonly number[] = spec.range; return lo === spec.default ? hi : lo; }
    case "choice": return (spec.choices as readonly string[]).find((c) => c !== spec.default);
    case "font": return "Georgia, serif";
    case "colour": return "#12ab9f";
  }
}

test("Every plugin setting has a row, with a default it may hold", () => {
  assert.deepEqual(Object.keys(SETTING_SPECS), KEYS);
  assert.deepEqual(sanitizeSettings({ ...DEFAULT_SETTINGS }), DEFAULT_SETTINGS);
  for (const key of KEYS) assert.equal(DEFAULT_SETTINGS[key], SETTING_SPECS[key].default, key);
});

test("Every plugin setting saved with a value that is not its default is still that value after loading", () => {
  for (const key of KEYS.filter((k) => k !== "settingsVersion")) {
    const value = otherValue(key);
    assert.notEqual(value, undefined, `${key} has another value to try`);
    assert.notEqual(value, DEFAULT_SETTINGS[key], `${key} is tried with a value that is not its default`);
    const loaded = sanitizeSettings({ ...DEFAULT_SETTINGS, [key]: value });
    assert.equal(loaded[key], value, `${key} is kept`);
    assert.deepEqual(loaded, { ...DEFAULT_SETTINGS, [key]: value }, `${key} changes nothing else`);
  }
});

test("Settings saved with no default left in them load as they were saved, and again", () => {
  const saved = Object.fromEntries(KEYS.map((key) => [key, otherValue(key)]));
  const loaded = sanitizeSettings(saved);
  assert.deepEqual(loaded, saved);
  assert.deepEqual(sanitizeSettings(JSON.parse(JSON.stringify(loaded))), loaded);
});

test("The ranges are those of the numeric settings, and no other", () => {
  const numeric = KEYS.filter((key) => SETTING_SPECS[key].kind === "number");
  assert.deepEqual(Object.keys(SETTING_RANGES), numeric);
  for (const key of numeric) {
    const [lo, hi, step] = (SETTING_RANGES as Record<string, readonly number[]>)[key];
    assert.ok(lo < hi && step > 0, `${key} has a range`);
    assert.ok(lo <= (DEFAULT_SETTINGS[key] as number) && (DEFAULT_SETTINGS[key] as number) <= hi, `${key}'s default is in its range`);
  }
});

test("A dropdown in the settings tab offers exactly the values its setting may hold", () => {
  for (const row of SETTING_SECTIONS.flatMap((s) => s.rows)) {
    if (row.kind !== "dropdown") continue;
    const spec = SETTING_SPECS[row.key];
    assert.equal(spec.kind, "choice", `${row.key} is chosen from a list`);
    if (spec.kind === "choice") assert.deepEqual(Object.keys(row.options), [...spec.choices], row.key);
  }
});

const COLLAGE: Required<CollageOverrides> = { gap: 2, radius: 12, height: 1.2, frame: "thick", frameColor: "white", captions: "overlay", aspect: 1.5 };

test("Every collage setting is read back from the canonical form and from a header it was written into", () => {
  assert.deepEqual(parseCollageMetadata(formatCollageMetadata(COLLAGE)), COLLAGE);
  let header = "> [!collage-3a]";
  header = setCollageOverride(header, "gap", COLLAGE.gap);
  header = setCollageOverride(header, "radius", COLLAGE.radius);
  header = setCollageOverride(header, "height", COLLAGE.height);
  header = setCollageChoice(header, "frame", COLLAGE.frame);
  header = setCollageChoice(header, "frameColor", COLLAGE.frameColor);
  header = setCollageChoice(header, "captions", COLLAGE.captions);
  header = setHeaderAspect(header, COLLAGE.aspect);
  assert.equal(header, `> [!collage-3a|${formatCollageMetadata(COLLAGE)}]`);
  assert.deepEqual(headerOverrides(header), COLLAGE);
});

const NOTE: Required<NoteGalleryOverrides> = { gap: 2, radius: 12, rowHeight: 300, frame: "hairline", frameColor: "black", galleryCaptions: "under" };

test("Every note gallery setting is read back from the property it was written to", () => {
  assert.deepEqual([...NOTE_GALLERY_KEYS].sort(), Object.keys(NOTE).sort());
  const fm: Record<string, unknown> = {};
  applyNoteGalleryChange(fm, NOTE_GALLERY_KEYS.map((key) => [key, NOTE[key]] as const));
  assert.equal(Object.keys(fm).length, NOTE_GALLERY_KEYS.length);
  assert.deepEqual(noteGalleryOverrides(fm), NOTE);
  // Live Preview reads the note's text, where every value is a string.
  assert.deepEqual(noteGalleryOverrides(Object.fromEntries(Object.entries(fm).map(([k, v]) => [k, String(v)]))), NOTE);
});
