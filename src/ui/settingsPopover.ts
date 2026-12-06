// The small settings popover opened from a block's toolbar.
//  - A collage: its own overrides of the plugin defaults (gap, corner radius, height, frame, frame
//    colour and captions), written to the note, with a reset beside each value and one button to return the whole
//    collage to the defaults.
//  - A gallery: the gap, corner radius, frame and captions for every gallery in this note (a gallery has no header
//    to hold its own), saved in the note's properties, with the same resets. The plugin-wide gallery
//    settings are changed only in the settings tab. To style one gallery on its own, convert it to a
//    collage in the editor.
// The plugin-wide settings for every gallery and collage are changed only in the settings tab, reached
// by the Plugin settings link. A block with nothing to save to (a collage not found in the editor, a
// gallery with no note) only points there.
import { setIcon, type TFile } from "obsidian";
import { followBlock } from "../core/block";
import { type ChoiceKey, type CollageOverrides } from "../core/overrides";
import { NOTE_KEYS, noteGalleryOverrides, type NoteGalleryKey, type NoteGalleryOverrides } from "../core/noteSettings";
import { SETTING_RANGES } from "../core/settings";
import type { ViewUpdate } from "@codemirror/view";
import type PatchworkPlugin from "../main";
import { clearOverrides, readOverrides, writeChoice, writeOverride } from "./blockOverrides";
import { choiceField, COLLAGE_CAPTION_CHOICES, FRAME_COLOR_CHOICES, FRAME_STYLE_CHOICES, GALLERY_CAPTION_CHOICES } from "./choiceField";
import { refFromCollage, type SettingsRequest } from "./editBridge";
import { moveTab, tabStops } from "./focusTrap";
import { settingSlider } from "./settingSlider";

type NumberKey = keyof typeof SETTING_RANGES;

let current: { el: HTMLElement; close: () => void; onUpdate: (u: ViewUpdate) => void } | null = null;

/** Keep an open popover pointed at its collage as the note changes above it. */
export function updateSettingsPopover(u: ViewUpdate): void { current?.onUpdate(u); }
export function closeSettingsPopover(): void { current?.close(); }

export interface PopoverOptions extends SettingsRequest {
  file: TFile | null;
  /** Where to place the popover instead of below the anchor: the cursor, for the keyboard command. */
  at?: { left: number; top: number; bottom: number };
  /** Opened from the keyboard: focus starts on the first setting rather than on the popover itself. */
  keyboard?: boolean;
  /** Where Escape returns focus; by default whatever had it when the popover opened. */
  returnTo?: HTMLElement;
}

export function openSettingsPopover(plugin: PatchworkPlugin, o: PopoverOptions): void {
  current?.close();
  const doc = o.anchor.ownerDocument;
  // Escape gives focus back here (the note, at the same cursor position).
  const before = o.returnTo ?? (doc.activeElement as HTMLElement | null);
  const el = doc.createElement("div");
  el.className = "pthwk-popover";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Patchwork settings");
  el.tabIndex = -1;

  const view = o.view;
  let pos = o.pos;
  const perCollage = o.kind === "collage" && view !== undefined && pos !== undefined;
  let own: CollageOverrides = perCollage ? readOverrides(view!, pos!) : {};
  /**
   * The collage's grid as it is on screen now. Saving a change redraws the block, which replaces the
   * element the popover was opened from, so look it up again by its position in the note.
   */
  const liveGrid = (): HTMLElement | undefined => {
    if (view && pos !== undefined) {
      for (const g of Array.from(view.dom.querySelectorAll<HTMLElement>(".pthwk-collage"))) {
        const callout = g.closest<HTMLElement>(".callout");
        if (callout && refFromCollage(callout)?.pos === pos) return g;
      }
    }
    return o.blockEl?.isConnected ? o.blockEl : undefined;
  };
  const hasOverrides = () => Object.keys(own).some((k) => k !== "aspect"); // a locked shape is not a setting

  // A gallery's note: its properties can give every gallery in it its own gap, radius, row height and frame.
  const galleryNote = o.kind === "gallery" && o.file ? o.file : null;
  let noteOwn: NoteGalleryOverrides = galleryNote ? noteGalleryOverrides(plugin.app.metadataCache.getFileCache(galleryNote)?.frontmatter) : {};
  const inNote = () => galleryNote !== null;
  /** Write the note's properties. The popover keeps its own copy: the metadata cache catches up later. */
  const writeNote = (change: Partial<Record<NoteGalleryKey, number | string | null>>) => {
    if (!galleryNote) return;
    for (const [k, v] of Object.entries(change) as [NoteGalleryKey, number | string | null][]) {
      if (v === null) delete noteOwn[k];
      else (noteOwn as Record<string, unknown>)[k] = v;
    }
    void plugin.app.fileManager.processFrontMatter(galleryNote, (fm: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(change) as [NoteGalleryKey, number | string | null][]) {
        if (v === null) delete fm[NOTE_KEYS[k]];
        else fm[NOTE_KEYS[k]] = v;
      }
    });
    refresh();
  };

  /** One setting's slider: for a collage, this collage's override; for a gallery, this note's value. */
  const slider = (label: string, key: NumberKey, ownKey?: "gap" | "radius" | "height") => {
    if (inNote() && (key === "gap" || key === "radius" || key === "rowHeight")) {
      // This note's value: saved to its properties when the slider is released.
      settingSlider(el, {
        label, range: SETTING_RANGES[key], value: noteOwn[key] ?? plugin.settings[key], overridden: noteOwn[key] !== undefined, key,
        onInput: () => {},
        onChange: (v) => writeNote({ [key]: v }),
        onReset: () => writeNote({ [key]: null }),
      });
      return;
    }
    if (perCollage && ownKey) {
      const overridden = own[ownKey] !== undefined;
      const value = overridden ? own[ownKey]! : plugin.settings[key];
      const cssVar = ownKey === "gap" ? "--pthwk-collage-gap" : "--pthwk-collage-radius";
      // Preview while dragging: gap and radius are CSS variables; height rescales the grid's shape.
      const preview = (v: number | null) => {
        const g = liveGrid();
        if (!g) return;
        if (ownKey === "height") {
          const base = Number(g.dataset.baseAspect);
          if (base > 0) g.style.aspectRatio = String(base / (v ?? plugin.settings.collageHeight));
        } else if (v === null) g.style.removeProperty(cssVar);
        else g.style.setProperty(cssVar, `${v}px`);
      };
      settingSlider(el, {
        label, range: SETTING_RANGES[key], value, overridden, key,
        onInput: preview,
        // Saved to the note when the slider is released: one undo step.
        onChange: (v) => { writeOverride(view!, pos!, ownKey, v); refresh(); },
        onReset: () => { writeOverride(view!, pos!, ownKey, null); preview(null); refresh(); },
      });
    }
  };

  /**
   * The frame and frame-colour buttons. For a collage they edit this collage's override (one undo step
   * per click); for a gallery, this note's value. The colour is shown only while there is a frame.
   */
  const frameFields = (styleKey: "frame" | "collageFrame", colorKey: "frameColor" | "collageFrameColor") => {
    const field = <K extends ChoiceKey>(ownKey: K, key: typeof styleKey | typeof colorKey, label: string, choices: typeof FRAME_STYLE_CHOICES | typeof FRAME_COLOR_CHOICES) => {
      if (inNote() && (key === "frame" || key === "frameColor")) {
        choiceField(el, {
          label, choices: choices as { value: string; label: string }[], value: noteOwn[key] ?? plugin.settings[key], key,
          overridden: noteOwn[key] !== undefined,
          onPick: (v) => writeNote({ [key]: v }),
          onReset: () => writeNote({ [key]: null }),
        });
        return;
      }
      if (!perCollage) return;
      const overridden = own[ownKey] !== undefined;
      const value = (overridden ? own[ownKey] : plugin.settings[key]) as string;
      choiceField(el, {
        label, choices: choices as { value: string; label: string }[], value, key, overridden,
        onPick: (v) => { writeChoice(view!, pos!, ownKey, v as never); refresh(); },
        onReset: () => { writeChoice(view!, pos!, ownKey, null); refresh(); },
      });
    };
    field("frame", styleKey, "Frame", FRAME_STYLE_CHOICES);
    const frame = perCollage ? own.frame ?? plugin.settings[styleKey] : noteOwn.frame ?? plugin.settings.frame;
    if (frame !== "none") field("frameColor", colorKey, "Frame colour", FRAME_COLOR_CHOICES);
  };

  /** Where captions show: this collage's own choice, or every gallery's in this note. */
  const captionsField = () => {
    if (perCollage) {
      choiceField(el, {
        label: "Captions", choices: COLLAGE_CAPTION_CHOICES, value: own.captions ?? plugin.settings.collageCaptions, key: "captions",
        overridden: own.captions !== undefined,
        onPick: (v) => { writeChoice(view!, pos!, "captions", v); refresh(); },
        onReset: () => { writeChoice(view!, pos!, "captions", null); refresh(); },
      });
    } else if (inNote()) {
      choiceField(el, {
        label: "Captions", choices: GALLERY_CAPTION_CHOICES, value: noteOwn.galleryCaptions ?? plugin.settings.galleryCaptions, key: "galleryCaptions",
        overridden: noteOwn.galleryCaptions !== undefined,
        onPick: (v) => writeNote({ galleryCaptions: v }),
        onReset: () => writeNote({ galleryCaptions: null }),
      });
    }
  };

  const check = (parent: HTMLElement, label: string, checked: boolean, onChange: (v: boolean) => void, title?: string) => {
    const row = parent.createEl("label", { cls: "pthwk-pop-check" });
    if (title) row.title = title;
    const box = row.createEl("input", { type: "checkbox" });
    box.checked = checked;
    row.createSpan({ text: label });
    box.addEventListener("change", () => onChange(box.checked));
  };

  const build = () => {
    el.replaceChildren();
    /** What the settings apply to, with the scope itself highlighted: few people read the whole hint. */
    const scopeHint = (scope: string, rest: string) => {
      const hint = el.createDiv({ cls: "pthwk-pop-hint" });
      hint.appendText("These apply to ");
      hint.createEl("strong", { cls: "pthwk-pop-scope", text: scope });
      hint.appendText(rest);
    };
    /** A break between the sliders and the choice groups (frame, frame colour, captions). */
    const groupBreak = () => el.createDiv({ cls: "pthwk-pop-group-break" });
    /** "Reset to plugin defaults", right under the settings it resets. */
    const addReset = (label: string, disabled: boolean, onClick: () => void) => {
      const row = el.createDiv({ cls: "pthwk-pop-actions" });
      const btn = row.createEl("button", { cls: "pthwk-pop-revert" });
      setIcon(btn.createSpan({ cls: "pthwk-pop-revert-icon" }), "rotate-ccw");
      btn.createSpan({ text: label });
      btn.disabled = disabled;
      btn.dataset.key = "revert";
      btn.addEventListener("click", onClick);
    };
    const head = el.createDiv({ cls: "pthwk-popover-head" });
    head.createDiv({ cls: "pthwk-popover-title", text: perCollage ? "This collage" : o.kind === "gallery" ? (galleryNote ? "Galleries in this note" : "Galleries") : "Collage" });
    const more = head.createEl("a", { cls: "pthwk-pop-more", text: "Plugin settings", href: "#" });
    more.addEventListener("click", (ev) => {
      ev.preventDefault();
      close();
      // Opening a specific settings tab has no public API; if it is unavailable nothing happens.
      const setting = (plugin.app as unknown as { setting?: { open: () => void; openTabById: (id: string) => void } }).setting;
      try { setting?.open(); setting?.openTabById(plugin.manifest.id); } catch { /* ignore */ }
    });
    // Clicking outside and Escape also close it, but nothing on screen says so.
    const shut = head.createEl("button", { cls: "pthwk-pop-close clickable-icon", attr: { "aria-label": "Close", type: "button" } });
    setIcon(shut, "x");
    shut.addEventListener("click", () => {
      close();
      if (before?.isConnected) before.focus({ preventScroll: true });
    });

    if (perCollage) {
      scopeHint("this collage only", ". Anything you don't change follows the plugin defaults.");
      slider("Gap", "collageGap", "gap");
      slider("Corner radius", "collageRadius", "radius");
      slider("Height", "collageHeight", "height");
      groupBreak();
      frameFields("collageFrame", "collageFrameColor");
      captionsField();
      addReset("Reset to plugin defaults", !hasOverrides(), () => {
        clearOverrides(view!, pos!);
        const g = liveGrid();
        g?.style.removeProperty("--pthwk-collage-gap");
        g?.style.removeProperty("--pthwk-collage-radius");
        const base = Number(g?.dataset.baseAspect);
        if (g && base > 0) g.style.aspectRatio = String(base / plugin.settings.collageHeight);
        refresh();
      });
    } else if (inNote()) {
      scopeHint("every gallery in this note", " and are saved in its properties. Anything you don't change follows the plugin defaults.");
      slider("Gap", "gap");
      slider("Corner radius", "radius");
      slider("Row height", "rowHeight");
      groupBreak();
      frameFields("frame", "frameColor");
      captionsField();
      addReset("Reset to plugin defaults", Object.keys(noteOwn).length === 0, () =>
        writeNote({ gap: null, radius: null, rowHeight: null, frame: null, frameColor: null, galleryCaptions: null }));
    } else {
      // Nothing to save to here: the settings for every gallery and collage are in the settings tab.
      el.createDiv({ cls: "pthwk-pop-hint", text: o.kind === "gallery"
        ? "Settings for every gallery are in Plugin settings."
        : "Open the note in Live Preview to change this collage. Settings for every collage are in Plugin settings." });
    }

    // The note switch is about the whole note, not this block's settings: its own footer, last.
    if (o.file) {
      const file = o.file;
      const foot = el.createDiv({ cls: "pthwk-pop-foot" });
      check(foot, "Use Patchwork in this note", plugin.noteEnabled(file), (v) => { void plugin.setNoteEnabled(file, v); },
        "Off adds patchwork: false to this note's properties.");
      foot.createDiv({ cls: "pthwk-pop-foot-hint", text: "Off shows this note's pictures as plain Obsidian images." });
    }
  };

  /** Re-read this collage's overrides from the note and redraw (after a write). */
  const refresh = () => {
    if (perCollage) own = readOverrides(view!, pos!);
    const active = (doc.activeElement as HTMLElement | null)?.dataset?.key;
    build();
    // Keep keyboard focus on the control being used (the redraw replaced it). A reset arrow or button
    // that is gone or disabled after its click hands focus to its slider, or the first setting.
    if (!active) return;
    const find = (k: string) => el.querySelector<HTMLElement>(`[data-key="${k}"]:not(:disabled)`);
    const setting = active.split(":")[0];
    (find(active) ?? find(setting) ?? el.querySelector<HTMLElement>(`[data-key^="${setting}:"].is-active`) ?? el.querySelector<HTMLElement>("input"))?.focus();
  };

  build();
  doc.body.appendChild(el);
  // Place below the button, kept inside the window.
  const r = o.at ?? o.anchor.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight;
  const left = Math.max(8, Math.min(r.left, doc.documentElement.clientWidth - w - 8));
  const top = r.bottom + 6 + h > doc.documentElement.clientHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6;
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  if (o.keyboard) (el.querySelector<HTMLElement>("input") ?? el).focus({ preventScroll: true });
  else el.focus({ preventScroll: true });
  // Tab and Shift+Tab go round the popover's own controls instead of leaving it open behind.
  el.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.altKey && !e.metaKey && !e.ctrlKey) moveTab(e, tabStops(el));
  });

  const onDown = (e: MouseEvent) => { if (!el.contains(e.target as Node)) close(); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    close();
    if (before?.isConnected) before.focus({ preventScroll: true });
  };
  function close() {
    doc.removeEventListener("mousedown", onDown, true);
    doc.removeEventListener("keydown", onKey, true);
    el.remove();
    if (current?.el === el) current = null;
  }
  // The toolbar button that opened us counts as outside; defer so its own click does not close us.
  window.setTimeout(() => doc.addEventListener("mousedown", onDown, true), 0);
  doc.addEventListener("keydown", onKey, true);
  const onUpdate = (u: ViewUpdate) => {
    if (u.view !== view || !u.docChanged || pos === undefined) return;
    pos = followBlock(u.startState.doc.toString(), pos, u.state.doc.toString(), u.changes.mapPos(pos, 1));
  };
  current = { el, close, onUpdate };
}
