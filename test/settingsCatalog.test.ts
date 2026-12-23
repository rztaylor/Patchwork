import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, SETTING_RANGES } from "../src/core/settings.ts";
import { sliderRange, SETTING_SECTIONS } from "../src/core/settingsCatalog.ts";

test("Every setting is listed once in the settings tab, with a name, except those chosen elsewhere", () => {
  const keys = SETTING_SECTIONS.flatMap((s) => s.rows).map((r) => r.key);
  const expected = Object.keys(DEFAULT_SETTINGS).filter((k) => k !== "settingsVersion" && k !== "trayOrder"); // the order is chosen in the editor's image list
  assert.deepEqual([...keys].sort(), [...expected].sort());
  for (const r of SETTING_SECTIONS.flatMap((s) => s.rows)) assert.ok(r.name.trim(), `${r.key} has a name`);
});

test("Each kind of row has what it needs to draw its control", () => {
  for (const r of SETTING_SECTIONS.flatMap((s) => s.rows)) {
    if (r.kind === "slider") assert.ok(sliderRange(r.key), `${r.key} has a range`);
    else assert.equal(sliderRange(r.key), undefined, `${r.key} is not numeric`);
    if (r.kind === "dropdown") assert.ok(String(DEFAULT_SETTINGS[r.key]) in r.options, `${r.key}'s default is an option`);
  }
  assert.equal(Object.keys(SETTING_RANGES).length, SETTING_SECTIONS.flatMap((s) => s.rows).filter((r) => r.kind === "slider").length);
});

test("Rows that depend on another setting are shown by default only when that setting allows", () => {
  const shown = (key: string) => SETTING_SECTIONS.flatMap((s) => s.rows).find((r) => r.key === key)!.shownWhen?.(DEFAULT_SETTINGS) ?? true;
  assert.equal(shown("maxHeight"), false); // limitHeight is off by default
  assert.equal(shown("frameColor"), false); // no frame by default
  assert.equal(shown("captionFontCustom"), false);
  assert.equal(shown("captionSize"), true); // the lightbox is on
  assert.equal(shown("captionBgOpacity"), false);
  assert.equal(shown("captionBgOpacity") || shown("captionBgColor"), false);
  assert.equal(SETTING_SECTIONS.flatMap((s) => s.rows).find((r) => r.key === "captionBgColor")!.shownWhen!({ ...DEFAULT_SETTINGS, captionBackground: "pill" }), true);
  assert.ok(SETTING_SECTIONS.every((s) => s.heading && s.rows.length));
});

test("Every setting's name is unique, so a search result names one setting", () => {
  const names = SETTING_SECTIONS.flatMap((s) => s.rows).map((r) => r.name);
  assert.equal(new Set(names).size, names.length);
});
