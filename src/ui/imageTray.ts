// The editor dialog's image tray: the vault's pictures, filtered (all, this note's, this folder's) and
// searched, which can be clicked to add (or to replace the selected image) or dragged onto a slot. One
// Tab stop for the whole tray; arrow keys, Home and End move between its pictures.
import { prepareFuzzySearch, setIcon, type TFile } from "obsidian";
import { gridStep } from "../core/keyboard";
import { isImageTarget } from "../core/params";
import { enableDrag, type DragOptions, type Side } from "./dragSwap";
import type { PanelContext } from "./panelContext";
import type { Block } from "./panelSource";

const TRAY_LIMIT = 60;

export type TrayFilter = "all" | "note" | "folder";

/** What the tray keeps between redraws of the dialog. */
export interface TrayState {
  query: string;
  filter: TrayFilter;
  /** The pictures shown, in order (at most TRAY_LIMIT). */
  list: TFile[];
  /** The picture that Tab lands on. */
  focus: number;
}

export const newTrayState = (): TrayState => ({ query: "", filter: "all", list: [], focus: 0 });

export interface TrayOptions {
  /** The block: its pictures are marked as already used, and its kind decides where a drop goes. */
  block: Block;
  /** The hidden file input behind "Add from your device…". */
  addInput: HTMLInputElement;
  /** The dialog: a drag ends on one of its slots. */
  scope: HTMLElement;
  between: DragOptions["between"];
  /** A picture clicked, or chosen with the keyboard. */
  pick(file: TFile): void;
  /** A picture dropped on slot `slot` (on its `side`, in a gallery). */
  dropOnSlot(file: TFile, slot: number, side: Side | undefined): void;
}

/** The vault's images, narrowed by the tray's filter and search. */
function trayFiles(ctx: PanelContext, state: TrayState): TFile[] {
  const sourcePath = ctx.source.sourcePath();
  let files = ctx.app.vault.getFiles().filter((f) => isImageTarget(f.path));
  if (state.filter === "note") {
    const used = ctx.app.metadataCache.resolvedLinks[sourcePath] ?? {};
    files = files.filter((f) => used[f.path]);
  } else if (state.filter === "folder") {
    const dir = sourcePath.includes("/") ? sourcePath.slice(0, sourcePath.lastIndexOf("/")) : "";
    files = files.filter((f) => (f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "") === dir);
  }
  const q = state.query.trim();
  if (q) {
    const match = prepareFuzzySearch(q);
    return files
      .map((f) => ({ f, r: match(f.path) }))
      .filter((x) => x.r)
      .sort((a, c) => c.r!.score - a.r!.score)
      .map((x) => x.f);
  }
  return files.sort((a, c) => c.stat.mtime - a.stat.mtime);
}

/** Draw the tray (heading, device button, filters, search and pictures) into `parent`. */
export function buildTray(parent: HTMLElement, ctx: PanelContext, state: TrayState, o: TrayOptions): void {
  parent.createEl("h4", { text: "Images" });
  const tools = parent.createDiv({ cls: "patchwork-tray-tools" });
  const device = tools.createEl("button", { text: "Add from your device…" });
  device.addEventListener("click", () => o.addInput.click());
  const chips = tools.createDiv({ cls: "patchwork-chips" });
  const chip = (f: TrayFilter, label: string) => {
    const c = chips.createEl("button", { text: label, cls: "patchwork-chip" });
    c.setAttribute("aria-pressed", String(state.filter === f));
    if (state.filter === f) c.addClass("is-selected");
    c.addEventListener("click", () => {
      state.filter = f;
      state.focus = 0;
      chips.querySelectorAll("button").forEach((x) => { x.removeClass("is-selected"); x.setAttribute("aria-pressed", "false"); });
      c.addClass("is-selected");
      c.setAttribute("aria-pressed", "true");
      fill();
    });
  };
  chip("all", "All");
  chip("note", "In this note");
  chip("folder", "This folder");
  const search = parent.createEl("input", { type: "search", placeholder: "Search images" });
  search.addClass("patchwork-search");
  search.setAttribute("aria-label", "Search images");
  search.value = state.query;
  search.addEventListener("input", () => { state.query = search.value; state.focus = 0; fill(); });
  const grid = parent.createDiv({ cls: "patchwork-tray-grid" });
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "Images in your vault (arrow keys move between them)");
  grid.addEventListener("keydown", (e) => {
    const tiles = Array.from(grid.querySelectorAll<HTMLElement>("[data-tile]"));
    const at = tiles.indexOf(e.target as HTMLElement);
    if (at < 0 || e.altKey || e.metaKey || e.ctrlKey) return;
    const top = tiles[0].offsetTop;
    const cols = tiles.filter((t) => t.offsetTop === top).length;
    const to = gridStep(at, e.key, tiles.length, cols);
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    tiles[to].focus();
  });
  grid.addEventListener("focusin", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-tile]");
    if (!t) return;
    state.focus = Number(t.dataset.tile);
    grid.querySelectorAll<HTMLElement>("[data-tile]").forEach((x) => { x.tabIndex = x === t ? 0 : -1; });
  });

  const fill = () => {
    grid.replaceChildren();
    const all = trayFiles(ctx, state);
    state.list = all.slice(0, TRAY_LIMIT);
    if (!state.list.length) { grid.createDiv({ cls: "patchwork-empty", text: "No images found." }); return; }
    const used = new Set(o.block.spans.map((s) => ctx.source.fileFor(s)?.path));
    state.list.forEach((f, i) => {
      const t = grid.createEl("button", { cls: "patchwork-imgtile" });
      t.type = "button";
      t.dataset.tile = String(i);
      t.tabIndex = i === Math.min(state.focus, state.list.length - 1) ? 0 : -1;
      const inUse = used.has(f.path);
      t.setAttribute("aria-label", inUse ? `${f.name} (already used)` : f.name);
      if (inUse) {
        t.addClass("is-used");
        setIcon(t.createSpan({ cls: "patchwork-used-mark" }), "check");
      }
      const img = t.createEl("img");
      img.loading = "lazy"; img.alt = "";
      img.src = ctx.app.vault.getResourcePath(f);
      t.createSpan({ cls: "patchwork-imgname", text: f.name });
      // Mouse and touch go through the pointer handler below; a click with no pointer (keyboard
      // Enter or Space, or assistive technology) adds the image directly.
      t.addEventListener("click", (e) => { if (e.detail === 0) o.pick(f); });
    });
    if (all.length > state.list.length) grid.createDiv({ cls: "patchwork-empty", text: `Showing ${state.list.length} of ${all.length}. Type to narrow the list.` });
  };
  fill();

  ctx.addCleanup(enableDrag({
    container: grid,
    scope: o.scope,
    itemSelector: "[data-tile]",
    dropSelector: "[data-slot]",
    between: o.between,
    onTap: (el) => { const f = state.list[Number(el.dataset.tile)]; if (f) o.pick(f); },
    onDrop: (el, target, side) => {
      const f = state.list[Number(el.dataset.tile)];
      if (!f || target.dataset.slot === undefined) return;
      o.dropOnSlot(f, Number(target.dataset.slot), side);
    },
  }));
}
