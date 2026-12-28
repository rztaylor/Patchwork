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
import type { BlockKind } from "../core/block";
import { focusKey } from "../core/focusKey";
import { kindInfo } from "./blockKinds";
import { editorLivePreviewField, setIcon, type TFile } from "obsidian";
import { SETTING_RANGES } from "../core/settings";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import type PatchworkPlugin from "../main";
import { choiceField } from "./choiceField";
import type { SettingsRequest } from "./editBridge";
import { findByFocusKey, moveTab, redrawKeepingFocus, tabStops } from "./focusTrap";
import { collageTarget, fieldValue, noteTarget, type FieldValue, type PopoverField, type PopoverTarget } from "./popoverTarget";
import { iconButton } from "./iconButton";
import { settingSlider } from "./settingSlider";
import { settingsButton } from "./toolbar";
import { drawnAt } from "../livePreview/drawnPlace";
import { openPluginSettings } from "../obsidian";
import { hoverEnds, nextFrame, whenFound, windowOf } from "../dom";

/** How long the keyboard command waits for a collage to be drawn, in ms: it usually takes three or four frames. */
const DRAW_WAIT = 500;

/** The open popover, or the one the keyboard command is about to open. */
let current: { close: () => void; onUpdate: (u: ViewUpdate) => void } | null = null;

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
  const el = createDiv();
  el.className = "patchwork-popover";
  el.setAttribute("role", "dialog");
  // Named through a hidden label, not aria-label: Obsidian would show that as a tooltip over all of it.
  const name = createSpan({ cls: "patchwork-sr-only", text: "Patchwork settings", attr: { id: "patchwork-popover-name" } });
  el.setAttribute("aria-labelledby", name.id);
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
    const save = (v: FieldValue | null) => written(t.write(f.key, v));
    if (f.kind === "slider") {
      settingSlider(el, {
        label: f.label, range: SETTING_RANGES[f.setting], value: value as number, overridden, key: f.key,
        // A preview while dragging; saved to the note when the slider is released: one undo step.
        onInput: (v) => t.preview?.(f.key, v),
        onChange: save,
        onReset: () => { const done = t.write(f.key, null); t.preview?.(f.key, null); written(done); },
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
    el.replaceChildren(name);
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
      btn.dataset.key = focusKey("revert");
      btn.addEventListener("click", onClick);
    };
    const head = el.createDiv({ cls: "patchwork-popover-head" });
    head.createDiv({ cls: "patchwork-popover-title", text: target?.title ?? kindInfo(o.kind).popoverTitle });
    const more = head.createEl("a", { cls: "patchwork-pop-more", text: "Plugin settings", href: "#" });
    more.addEventListener("click", (ev) => {
      ev.preventDefault();
      close();
      openPluginSettings(plugin.app, plugin.manifest.id);
    });
    // Clicking outside and Escape also close it, but nothing on screen says so.
    iconButton(head, "x", "Close", () => {
      close();
      if (before?.isConnected) before.focus({ preventScroll: true });
    }, { cls: "patchwork-pop-close clickable-icon" });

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
      addReset("Reset to plugin defaults", !target.hasOwn(), () => written(target.clear()));
    } else {
      // Nothing to save to here: the settings for every gallery and collage are in the settings tab.
      el.createDiv({ cls: "patchwork-pop-hint", text: kindInfo(o.kind).popoverHint });
    }

    // The note switch is about the whole note, not this block's settings: its own footer, last.
    if (o.file) {
      const file = o.file;
      const foot = el.createDiv({ cls: "patchwork-pop-foot" });
      check(foot, "Use Patchwork in this note", plugin.noteEnabled(file), (v) => { void plugin.setNoteEnabled(file, v).then(redrawIfFailed); },
        "Off adds patchwork: false to this note's properties.");
      foot.createDiv({ cls: "patchwork-pop-foot-hint", text: "Off shows this note's pictures as plain Obsidian images." });
    }
  };

  /** Re-read the saved values and redraw (after a write). */
  const refresh = () => {
    target?.reload();
    // Keep keyboard focus on the control being used (the redraw replaced it). A reset arrow or button
    // that is gone or disabled after its click hands focus to its slider, or the first setting.
    redrawKeepingFocus(el, el, () => { build(); }, (was) =>
      (was.dataset.key ? findByFocusKey(el, was.dataset.key) : null) ?? el.querySelector<HTMLElement>("input"));
  };

  /** Show the saved values again when a write failed (a notice has said so). */
  const redrawIfFailed = (saved: boolean) => { if (!saved && el.isConnected) refresh(); };
  /** After a write: show it at once, and what is really saved if it then fails. */
  const written = (done: Promise<boolean> | void) => { refresh(); void done?.then(redrawIfFailed); };

  build();
  doc.body.appendChild(el);
  // Place below the button, kept inside the window.
  const r = o.at ?? o.anchor.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight;
  const left = Math.max(8, Math.min(r.left, doc.documentElement.clientWidth - w - 8));
  const height = doc.documentElement.clientHeight;
  const top = r.bottom + 6 + h > height ? r.top - h - 6 : r.bottom + 6;
  el.style.left = `${left}px`;
  // The gear can be scrolled out of view when the popover is opened by the command.
  el.style.top = `${Math.max(8, Math.min(top, height - h))}px`;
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
    unfollow?.();
    hoverEnds(el);
    el.remove();
    if (current === popover) current = null;
  }
  // The toolbar button that opened us counts as outside; defer so its own click does not close us.
  windowOf(doc).setTimeout(() => doc.addEventListener("mousedown", onDown, true), 0);
  doc.addEventListener("keydown", onKey, true);
  // If its note moves to another window, it would stay behind in this one. Its changes are already saved.
  const unfollow = o.view?.scrollDOM.onWindowMigrated(close);
  const popover = { close, onUpdate: (u: ViewUpdate) => target?.follow?.(u) };
  current = popover;
}

/**
 * Open the popover for the block at the cursor (the keyboard command). The editor shows a block's
 * source while it has focus, and draws it once focus leaves (the popover takes it). Let it draw first,
 * so the popover sits under the block's toolbar Settings button, as after a click, and previews changes
 * on the block. If it is not drawn, place it at the cursor. Only a collage in Live Preview is waited for:
 * a gallery is drawn at once if at all, and Source mode draws neither.
 */
export function openSettingsAtCursor(plugin: PatchworkPlugin, cm: EditorView, block: { kind: BlockKind; from: number; to: number; file: TFile | null }): void {
  current?.close();
  // Where the cursor shows now: once focus leaves, the lines it is in may give way to a callout.
  const cursor = cm.coordsAtPos(cm.state.selection.main.head) ?? undefined;
  cm.contentDOM.blur();
  let { from, to } = block;
  const find = () => Array.from(cm.contentDOM.querySelectorAll<HTMLElement>(".patchwork-collage, .patchwork-gallery")).find((g) => {
    const p = drawnAt(g)?.pos;
    return p !== undefined && p >= from && p <= to && settingsButton(g);
  }) ?? null;
  const open = (drawn: HTMLElement | null) => {
    const gear = drawn && settingsButton(drawn);
    openSettingsPopover(plugin, {
      anchor: gear ?? cm.contentDOM, kind: block.kind, view: cm, pos: from, blockEl: drawn ?? undefined,
      file: block.file, at: gear ? undefined : cursor, keyboard: true, returnTo: cm.contentDOM,
    });
  };
  const wait = block.kind === "collage" && cm.state.field(editorLivePreviewField, false) ? DRAW_WAIT : 0;
  let stop = nextFrame(cm.dom, () => { stop = whenFound(cm.dom, find, wait, open); });
  const waiting = {
    close: () => { stop(); if (current === waiting) current = null; },
    onUpdate: (u: ViewUpdate) => { if (u.view === cm) { from = u.changes.mapPos(from); to = u.changes.mapPos(to); } },
  };
  current = waiting;
}
