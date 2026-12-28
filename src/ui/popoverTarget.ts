// What the settings popover edits, and where it saves it:
//  - one collage: its own overrides of the plugin defaults, written to its callout header;
//  - every gallery in one note: values written to the note's properties.
// Each target lists its fields once. The popover draws and saves every field the same way through its
// target, so adding a setting is one line in a field list (plus the target's own storage, if new). A field
// names the plugin setting it falls back to, so that one comes first. A new collage slider also needs a row in
// `PREVIEW_VAR`, or its own case in `preview`: without it, its value shows on the page only once saved.
import type { App, TFile } from "obsidian";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import {
  applyNoteGalleryChange, CLEAR_NOTE_GALLERY, noteGalleryOverrides, withNoteGalleryChange,
  type NoteGalleryChange, type NoteGalleryKey, type NoteGalleryOverrides,
} from "../core/noteSettings";
import { isOverrideKey, OVERRIDE_KEYS, type ChoiceKey, type CollageOverrides, type OverrideKey } from "../core/overrides";
import { SETTING_RANGES, type PatchworkSettings } from "../core/settings";
import { scaledAspect } from "../core/templates";
import { clearOverrides, readOverrides, writeChoice, writeOverride } from "./blockOverrides";
import { COLLAGE_CAPTION_CHOICES, FRAME_COLOR_CHOICES, FRAME_STYLE_CHOICES, GALLERY_CAPTION_CHOICES, type Choice } from "./choiceField";
import { drawnAt } from "../livePreview/drawnPlace";
import { followUpdate } from "./panelSource";
import { writeProperties } from "../properties";

export type FieldValue = number | string;

/** A plugin setting a slider falls back to. */
type NumberSetting = keyof typeof SETTING_RANGES;
/** A plugin setting a row of choices falls back to. */
type ChoiceSetting = "frame" | "frameColor" | "collageFrame" | "collageFrameColor" | "galleryCaptions" | "collageCaptions";

interface FieldBase<K extends string> {
  /** The target's own name for the setting; also marks its controls so focus can be found after a redraw. */
  key: K;
  label: string;
}

export interface SliderField<K extends string = string> extends FieldBase<K> {
  kind: "slider";
  /** The plugin setting used while the target has no value of its own; also gives the slider's range. */
  setting: NumberSetting;
}

export interface ChoiceRowField<K extends string = string> extends FieldBase<K> {
  kind: "choice";
  setting: ChoiceSetting;
  choices: readonly Choice<string>[];
  /** Shown only when this holds, given each field's value as used (own, else the default). */
  shownWhen?: (value: (key: K) => FieldValue | undefined) => boolean;
}

export type PopoverField<K extends string = string> = SliderField<K> | ChoiceRowField<K>;

export interface PopoverTarget<K extends string = string> {
  /** The popover's title and what its hint says the settings apply to. */
  title: string;
  scope: string;
  scopeRest: string;
  fields: readonly PopoverField<K>[];
  /** The target's own value for a setting, or undefined while it follows the plugin default. */
  own(key: K): FieldValue | undefined;
  /** Whether any setting has a value of its own (enables "Reset to plugin defaults"). */
  hasOwn(): boolean;
  /** Save a value, or with null return the setting to the plugin default. Where that takes a moment, whether it was saved. */
  write(key: K, value: FieldValue | null): Promise<boolean> | void;
  /** Return every setting to the plugin defaults. Answers as `write` does. */
  clear(): Promise<boolean> | void;
  /** Show a slider's value on the page while it is dragged, before it is saved (null: the default). */
  preview?(key: K, value: number | null): void;
  /** Read the saved values again (after a write). */
  reload(): void;
  /** Keep pointing at the same block as the note changes. */
  follow?(u: ViewUpdate): void;
}

/** The value a field shows: the target's own, else the plugin default. */
export function fieldValue<K extends string>(t: PopoverTarget<K>, f: PopoverField<K>, settings: PatchworkSettings): FieldValue {
  return t.own(f.key) ?? settings[f.setting];
}

const frameShown = <K extends string>(frameKey: K) => (value: (key: K) => FieldValue | undefined) => value(frameKey) !== "none";

type CollageKey = OverrideKey | ChoiceKey;
const COLLAGE_FIELDS: readonly PopoverField<CollageKey>[] = [
  { kind: "slider", key: "gap", label: "Gap", setting: "collageGap" },
  { kind: "slider", key: "radius", label: "Corner radius", setting: "collageRadius" },
  { kind: "slider", key: "height", label: "Height", setting: "collageHeight" },
  { kind: "choice", key: "frame", label: "Frame", setting: "collageFrame", choices: FRAME_STYLE_CHOICES },
  { kind: "choice", key: "frameColor", label: "Frame colour", setting: "collageFrameColor", choices: FRAME_COLOR_CHOICES, shownWhen: frameShown("frame") },
  { kind: "choice", key: "captions", label: "Captions", setting: "collageCaptions", choices: COLLAGE_CAPTION_CHOICES },
];

const NOTE_FIELDS: readonly PopoverField<NoteGalleryKey>[] = [
  { kind: "slider", key: "gap", label: "Gap", setting: "gap" },
  { kind: "slider", key: "radius", label: "Corner radius", setting: "radius" },
  { kind: "slider", key: "rowHeight", label: "Row height", setting: "rowHeight" },
  { kind: "choice", key: "frame", label: "Frame", setting: "frame", choices: FRAME_STYLE_CHOICES },
  { kind: "choice", key: "frameColor", label: "Frame colour", setting: "frameColor", choices: FRAME_COLOR_CHOICES, shownWhen: frameShown("frame") },
  { kind: "choice", key: "galleryCaptions", label: "Captions", setting: "galleryCaptions", choices: GALLERY_CAPTION_CHOICES },
];

/** The grid's CSS variable a slider previews through. */
const PREVIEW_VAR: Partial<Record<CollageKey, string>> = { gap: "--patchwork-collage-gap", radius: "--patchwork-collage-radius" };

/**
 * One collage's own overrides, in its header line (each save is one undo step). `at` is a position in
 * the collage; `blockEl` the grid it was opened from, used when it cannot be found again by position.
 */
export function collageTarget(view: EditorView, at: number, blockEl: HTMLElement | undefined, settings: () => PatchworkSettings): PopoverTarget<CollageKey> {
  /** Null once an Undo or Redo took the collage away: then nothing is written. */
  let pos: number | null = at;
  let own: CollageOverrides = readOverrides(view, pos);
  /**
   * The collage's grid as it is on screen now. Saving a change redraws the block, which replaces the
   * element the popover was opened from, so look it up again by its position in the note.
   */
  const liveGrid = (): HTMLElement | undefined => {
    for (const g of Array.from(view.dom.querySelectorAll<HTMLElement>(".patchwork-collage"))) {
      const callout = g.closest<HTMLElement>(".callout");
      if (callout && drawnAt(callout)?.pos === pos) return g;
    }
    return blockEl?.isConnected ? blockEl : undefined;
  };
  // Gap and radius are CSS variables on the grid; height rescales the grid's shape.
  const preview = (key: CollageKey, v: number | null) => {
    const g = liveGrid();
    if (!g) return;
    const cssVar = PREVIEW_VAR[key];
    if (cssVar) {
      if (v === null) g.style.removeProperty(cssVar);
      else g.style.setProperty(cssVar, `${v}px`);
    } else if (key === "height") {
      const base = Number(g.dataset.baseAspect);
      if (base > 0) g.style.setProperty("--patchwork-aspect", String(scaledAspect(base, v ?? settings().collageHeight)));
    }
  };
  return {
    title: "This collage",
    scope: "this collage only",
    scopeRest: ". Anything you don't change follows the plugin defaults.",
    fields: COLLAGE_FIELDS,
    own: (key) => own[key],
    hasOwn: () => Object.keys(own).some((k) => k !== "aspect"), // a locked shape is not a setting
    write(key, value) {
      if (isOverrideKey(key)) writeOverride(view, pos, key, value as number | null);
      else writeChoice(view, pos, key, value as never);
    },
    clear() {
      clearOverrides(view, pos);
      for (const key of OVERRIDE_KEYS) preview(key, null);
    },
    preview,
    reload() { own = readOverrides(view, pos); },
    follow(u) {
      if (u.view === view && pos !== null) pos = followUpdate(u, pos, settings().sameLine);
    },
  };
}

/**
 * Every gallery's values in one note, in its properties. The target keeps its own copy, since the
 * metadata cache catches up with a write only later.
 */
export function noteTarget(app: App, file: TFile): PopoverTarget<NoteGalleryKey> {
  /** What the note holds, and what the popover shows: ahead of it while a write is under way. */
  let saved: NoteGalleryOverrides = noteGalleryOverrides(app.metadataCache.getFileCache(file)?.frontmatter);
  let own = saved;
  let writing = 0;
  const save = async (change: NoteGalleryChange): Promise<boolean> => {
    own = withNoteGalleryChange(own, change);
    writing++;
    const done = await writeProperties(app, file, (fm) => applyNoteGalleryChange(fm, change));
    if (done) saved = withNoteGalleryChange(saved, change);
    if (!--writing) own = saved;
    return done;
  };
  return {
    title: "Galleries in this note",
    scope: "every gallery in this note",
    scopeRest: " and are saved in its properties. Anything you don't change follows the plugin defaults.",
    fields: NOTE_FIELDS,
    own: (key) => own[key],
    hasOwn: () => Object.keys(own).length > 0,
    write: (key, value) => save([[key, value]]),
    clear: () => save(CLEAR_NOTE_GALLERY),
    reload() { /* the copy above is already current */ },
  };
}
