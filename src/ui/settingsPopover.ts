// The small settings popover opened from a block's toolbar: the options you most often want while
// looking at a gallery or collage, applied live, plus a per-note switch and a link to the full tab.
import type { TFile } from "obsidian";
import { SETTING_RANGES, type PatchworkSettings } from "../core/settings";
import type PatchworkPlugin from "../main";

type NumberKey = keyof typeof SETTING_RANGES;
type BooleanKey = "lightbox" | "fitExplicitTemplates";

let current: { el: HTMLElement; close: () => void } | null = null;

export interface PopoverOptions { anchor: HTMLElement; kind: "gallery" | "collage"; file: TFile | null }

export function openSettingsPopover(plugin: PatchworkPlugin, o: PopoverOptions): void {
  current?.close();
  const doc = o.anchor.ownerDocument;
  const el = doc.createElement("div");
  el.className = "pthwk-popover";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Patchwork settings");
  el.tabIndex = -1;

  el.createEl("div", { cls: "pthwk-popover-title", text: o.kind === "gallery" ? "Gallery settings" : "Collage settings" });

  const s = plugin.settings;
  const slider = (label: string, key: NumberKey) => {
    const [lo, hi, step] = SETTING_RANGES[key];
    const row = el.createDiv({ cls: "pthwk-pop-row" });
    row.createSpan({ cls: "pthwk-pop-label", text: label });
    const input = row.createEl("input", { type: "range" });
    input.min = String(lo); input.max = String(hi); input.step = String(step);
    input.value = String(s[key]);
    const readout = row.createSpan({ cls: "pthwk-pop-value", text: String(s[key]) });
    input.addEventListener("input", () => {
      readout.setText(input.value);
      plugin.updateSettings({ [key]: Number(input.value) } as Partial<PatchworkSettings>);
    });
  };
  const check = (label: string, checked: boolean, onChange: (v: boolean) => void, title?: string) => {
    const row = el.createEl("label", { cls: "pthwk-pop-check" });
    if (title) row.title = title;
    const box = row.createEl("input", { type: "checkbox" });
    box.checked = checked;
    row.createSpan({ text: label });
    box.addEventListener("change", () => onChange(box.checked));
  };
  const flag = (key: BooleanKey) => (v: boolean) => plugin.updateSettings({ [key]: v } as Partial<PatchworkSettings>);

  if (o.kind === "gallery") {
    slider("Row height", "targetHeight");
    slider("Most per row", "maxPerRow");
    slider("Gap", "gap");
    slider("Corner radius", "radius");
  } else {
    slider("Gap", "collageGap");
    slider("Corner radius", "collageRadius");
    check("Fit named templates to the pictures", s.fitExplicitTemplates, flag("fitExplicitTemplates"),
      "Auto collages always pick the shape that crops least. This does the same for [!collage-3d] and the like.");
  }
  check("Open images in the lightbox", s.lightbox, flag("lightbox"));
  if (o.file) {
    const file = o.file;
    check("Use Patchwork in this note", plugin.noteEnabled(file), (v) => { void plugin.setNoteEnabled(file, v); },
      "Off adds patchwork: false to this note's properties.");
  }
  const more = el.createEl("button", { cls: "pthwk-pop-more", text: "More settings…" });
  more.addEventListener("click", () => {
    close();
    // Opening a specific settings tab has no public API; fall back to a hint if it is unavailable.
    const setting = (plugin.app as unknown as { setting?: { open: () => void; openTabById: (id: string) => void } }).setting;
    try { setting?.open(); setting?.openTabById(plugin.manifest.id); } catch { /* ignore */ }
  });

  doc.body.appendChild(el);
  // Place below the button, kept inside the window.
  const r = o.anchor.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight;
  const left = Math.max(8, Math.min(r.left, doc.documentElement.clientWidth - w - 8));
  const top = r.bottom + 6 + h > doc.documentElement.clientHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6;
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  el.focus({ preventScroll: true });

  const onDown = (e: MouseEvent) => { if (!el.contains(e.target as Node)) close(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  function close() {
    doc.removeEventListener("mousedown", onDown, true);
    doc.removeEventListener("keydown", onKey, true);
    el.remove();
    if (current?.el === el) current = null;
  }
  // The toolbar button that opened us counts as outside; defer so its own click does not close us.
  window.setTimeout(() => doc.addEventListener("mousedown", onDown, true), 0);
  doc.addEventListener("keydown", onKey, true);
  current = { el, close };
}
