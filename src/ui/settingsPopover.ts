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
// gallery with no note) only points there. What is shown and where it is saved comes from the block's
// target (`popoverTarget.ts`); this file draws every field the same way.
import { setIcon, type TFile } from "obsidian";
import { SETTING_RANGES } from "../core/settings";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import type PatchworkPlugin from "../main";
import { choiceField } from "./choiceField";
import type { SettingsRequest } from "./editBridge";
import { moveTab, tabStops } from "./focusTrap";
import { collageTarget, fieldValue, noteTarget, type FieldValue, type PopoverField, type PopoverTarget } from "./popoverTarget";
import { settingSlider } from "./settingSlider";
import { openPluginSettings } from "../obsidian";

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
  el.className = "patchwork-popover";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Patchwork settings");
  el.tabIndex = -1;

  // What the settings are saved to: this collage's header, or the gallery note's properties. A block
  // with neither (a collage not found in the editor, a gallery with no note) only points to the settings tab.
  const target: PopoverTarget | null =
    o.kind === "collage" && o.view && o.pos !== undefined ? collageTarget(o.view, o.pos, o.blockEl, () => plugin.settings)
    : o.kind === "gallery" && o.file ? noteTarget(plugin.app, o.file)
    : null;

  /** One field: a slider or a row of choices, saved through the target. */
  const field = (t: PopoverTarget, f: PopoverField) => {
    const own = t.own(f.key);
    const value = fieldValue(t, f, plugin.settings);
    const overridden = own !== undefined;
    const save = (v: FieldValue | null) => { t.write(f.key, v); refresh(); };
    if (f.kind === "slider") {
      settingSlider(el, {
        label: f.label, range: SETTING_RANGES[f.setting], value: value as number, overridden, key: f.key,
        // A preview while dragging; saved to the note when the slider is released: one undo step.
        onInput: (v) => t.preview?.(f.key, v),
        onChange: save,
        onReset: () => { t.write(f.key, null); t.preview?.(f.key, null); refresh(); },
      });
    } else {
      choiceField(el, {
        label: f.label, choices: f.choices, value: value as string, key: f.key, overridden,
        onPick: save,
        onReset: () => save(null),
      });
    }
  };

  const check = (parent: HTMLElement, label: string, checked: boolean, onChange: (v: boolean) => void, title?: string) => {
    const row = parent.createEl("label", { cls: "patchwork-pop-check" });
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
      const hint = el.createDiv({ cls: "patchwork-pop-hint" });
      hint.appendText("These apply to ");
      hint.createEl("strong", { cls: "patchwork-pop-scope", text: scope });
      hint.appendText(rest);
    };
    /** "Reset to plugin defaults", right under the settings it resets. */
    const addReset = (label: string, disabled: boolean, onClick: () => void) => {
      const row = el.createDiv({ cls: "patchwork-pop-actions" });
      const btn = row.createEl("button", { cls: "patchwork-pop-revert" });
      setIcon(btn.createSpan({ cls: "patchwork-pop-revert-icon" }), "rotate-ccw");
      btn.createSpan({ text: label });
      btn.disabled = disabled;
      btn.dataset.key = "revert";
      btn.addEventListener("click", onClick);
    };
    const head = el.createDiv({ cls: "patchwork-popover-head" });
    head.createDiv({ cls: "patchwork-popover-title", text: target?.title ?? (o.kind === "gallery" ? "Galleries" : "Collage") });
    const more = head.createEl("a", { cls: "patchwork-pop-more", text: "Plugin settings", href: "#" });
    more.addEventListener("click", (ev) => {
      ev.preventDefault();
      close();
      openPluginSettings(plugin.app, plugin.manifest.id);
    });
    // Clicking outside and Escape also close it, but nothing on screen says so.
    const shut = head.createEl("button", { cls: "patchwork-pop-close clickable-icon", attr: { "aria-label": "Close", type: "button" } });
    setIcon(shut, "x");
    shut.addEventListener("click", () => {
      close();
      if (before?.isConnected) before.focus({ preventScroll: true });
    });

    if (target) {
      scopeHint(target.scope, target.scopeRest);
      const valueOf = (key: string) => {
        const f = target.fields.find((x) => x.key === key);
        return f && fieldValue(target, f, plugin.settings);
      };
      let last: PopoverField["kind"] | null = null;
      for (const f of target.fields) {
        if (f.kind === "choice" && f.shownWhen && !f.shownWhen(valueOf)) continue;
        // A break between the sliders and the choice groups (frame, frame colour, captions).
        if (last === "slider" && f.kind === "choice") el.createDiv({ cls: "patchwork-pop-group-break" });
        last = f.kind;
        field(target, f);
      }
      addReset("Reset to plugin defaults", !target.hasOwn(), () => { target.clear(); refresh(); });
    } else {
      // Nothing to save to here: the settings for every gallery and collage are in the settings tab.
      el.createDiv({ cls: "patchwork-pop-hint", text: o.kind === "gallery"
        ? "Settings for every gallery are in Plugin settings."
        : "Open the note in Live Preview to change this collage. Settings for every collage are in Plugin settings." });
    }

    // The note switch is about the whole note, not this block's settings: its own footer, last.
    if (o.file) {
      const file = o.file;
      const foot = el.createDiv({ cls: "patchwork-pop-foot" });
      check(foot, "Use Patchwork in this note", plugin.noteEnabled(file), (v) => { void plugin.setNoteEnabled(file, v); },
        "Off adds patchwork: false to this note's properties.");
      foot.createDiv({ cls: "patchwork-pop-foot-hint", text: "Off shows this note's pictures as plain Obsidian images." });
    }
  };

  /** Re-read the saved values and redraw (after a write). */
  const refresh = () => {
    target?.reload();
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
  current = { el, close, onUpdate: (u) => target?.follow?.(u) };
}

/**
 * Open the popover for the block at the cursor (the keyboard command). The editor shows a block's
 * source while it has focus, and draws it once focus leaves (the popover takes it). Let it draw first,
 * so the popover sits under the block's toolbar Settings button, as after a click, and previews changes
 * on the block. If it is not drawn, place it at the cursor.
 */
export function openSettingsAtCursor(plugin: PatchworkPlugin, cm: EditorView, block: { kind: "collage" | "gallery"; from: number; to: number; file: TFile | null }): void {
  cm.contentDOM.blur();
  const open = () => {
    const drawn = Array.from(cm.contentDOM.querySelectorAll<HTMLElement>(".patchwork-collage, .patchwork-gallery")).find((g) => {
      try { const p = cm.posAtDOM(g); return p >= block.from && p <= block.to; } catch { return false; }
    });
    const gear = drawn?.querySelector<HTMLElement>(":scope > .patchwork-toolbar button[aria-label='Settings']") ?? undefined;
    const at = gear ? undefined : cm.coordsAtPos(cm.state.selection.main.head) ?? undefined;
    openSettingsPopover(plugin, {
      anchor: gear ?? cm.contentDOM, kind: block.kind, view: cm, pos: block.from, blockEl: gear ? drawn : undefined,
      file: block.file, at, keyboard: true, returnTo: cm.contentDOM,
    });
  };
  const win = cm.contentDOM.ownerDocument.defaultView ?? window;
  win.requestAnimationFrame(() => win.requestAnimationFrame(open));
}
