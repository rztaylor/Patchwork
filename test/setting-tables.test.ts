// Each family of setting is described in one table. These tests go through every row of each, so a
// setting added without what it needs to be kept, read or written fails here by name.
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, SETTING_RANGES, SETTING_SPECS, SETTINGS_VERSION, sanitizeSettings, type PatchworkSettings } from "../src/core/settings.ts";
import { SETTING_SECTIONS } from "../src/core/settingsCatalog.ts";
import { applyNoteGalleryChange, NOTE_GALLERY_KEYS, noteGalleryOverrides, type NoteGalleryOverrides } from "../src/core/noteSettings.ts";
import { formatCollageMetadata, headerOverrides, isOverrideKey, OVERRIDE_KEYS, parseCollageMetadata, setCollageChoice, setCollageOverride, setHeaderAspect, type CollageOverrides } from "../src/core/overrides.ts";

type Key = keyof PatchworkSettings;
const KEYS = Object.keys(DEFAULT_SETTINGS) as Key[];

/** Every value the setting may be tried with that is not its default, as it would be saved. */
function otherValues(key: Key): unknown[] {
  const spec = SETTING_SPECS[key];
  switch (spec.kind) {
    case "version": return [SETTINGS_VERSION];
    case "toggle": return [!spec.default];
    case "number": { const [lo, hi]: readonly number[] = spec.range; return [lo, hi].filter((v) => v !== spec.default); }
    case "choice": return (spec.choices as readonly string[]).filter((c) => c !== spec.default);
    case "font": return ["Georgia, serif"];
    case "colour": return ["#12ab9f"];
  }
}

test("Every plugin setting has a row, with a default it may hold", () => {
  assert.deepEqual(Object.keys(SETTING_SPECS), KEYS);
  assert.deepEqual(sanitizeSettings({ ...DEFAULT_SETTINGS }), DEFAULT_SETTINGS);
  for (const key of KEYS) assert.equal(DEFAULT_SETTINGS[key], SETTING_SPECS[key].default, key);
});

test("Every plugin setting saved with a value that is not its default is still that value after loading", () => {
  for (const key of KEYS.filter((k) => k !== "settingsVersion")) {
    const values = otherValues(key);
    assert.ok(values.length > 0, `${key} has another value to try`);
    for (const value of values) {
      assert.notEqual(value, DEFAULT_SETTINGS[key], `${key} is tried with a value that is not its default`);
      const loaded = sanitizeSettings({ ...DEFAULT_SETTINGS, [key]: value });
      assert.equal(loaded[key], value, `${key}: ${String(value)} is kept`);
      assert.deepEqual(loaded, { ...DEFAULT_SETTINGS, [key]: value }, `${key} changes nothing else`);
    }
  }
});

test("Every value a choice setting may hold is kept, its default too", () => {
  for (const key of KEYS) {
    const spec = SETTING_SPECS[key];
    if (spec.kind !== "choice") continue;
    assert.ok((spec.choices as readonly string[]).includes(spec.default), `${key}'s default is one of its choices`);
    for (const choice of spec.choices) assert.equal(sanitizeSettings({ [key]: choice })[key], choice, `${key}: ${choice}`);
  }
});

test("Settings saved with no default left in them load as they were saved, and again", () => {
  const saved = Object.fromEntries(KEYS.map((key) => [key, otherValues(key)[0]]));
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

const COLLAGE_SETTINGS = (Object.keys(COLLAGE) as (keyof CollageOverrides)[]).filter((key) => key !== "aspect");

/** One of `COLLAGE`'s settings written into a header the way the popover writes it. */
const written = (header: string, key: (typeof COLLAGE_SETTINGS)[number]): string =>
  isOverrideKey(key) ? setCollageOverride(header, key, COLLAGE[key]) : setCollageChoice(header, key, COLLAGE[key]);

test("Every collage setting is read back from the canonical form and from a header it was written into", () => {
  assert.deepEqual(parseCollageMetadata(formatCollageMetadata(COLLAGE)), COLLAGE);
  for (const key of COLLAGE_SETTINGS) assert.deepEqual(headerOverrides(written("> [!collage-3a]", key)), { [key]: COLLAGE[key] }, key);
  const header = setHeaderAspect(COLLAGE_SETTINGS.reduce(written, "> [!collage-3a]"), COLLAGE.aspect);
  assert.equal(header, `> [!collage-3a|${formatCollageMetadata(COLLAGE)}]`);
  assert.deepEqual(headerOverrides(header), COLLAGE);
});

test("The collage settings written as numbers are those that hold a number, apart from the kept shape", () => {
  const numeric = COLLAGE_SETTINGS.filter((key) => typeof COLLAGE[key] === "number");
  assert.deepEqual(OVERRIDE_KEYS, numeric);
  assert.deepEqual(COLLAGE_SETTINGS.filter(isOverrideKey), numeric);
  assert.equal(isOverrideKey("aspect"), false);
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
