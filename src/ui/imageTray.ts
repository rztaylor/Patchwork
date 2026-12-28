// The editor dialog's image tray: the vault's pictures, filtered (all, this note's, this folder's),
// searched and sorted, which can be clicked to add (or to replace the selected image) or dragged onto a
// slot. They are drawn a batch at a time as the tray is scrolled. One Tab stop for the whole tray; arrow
// keys, Home and End move between its pictures, drawn yet or not.
import { type App, Menu, prepareFuzzySearch, setIcon, type TAbstractFile, type TFile } from "obsidian";
import { gridStep } from "../core/keyboard";
import { trayCount, trayPictures, type TrayFilter, type TrayOrder } from "../core/files";
import { enableDrag, type DragOptions, type Side } from "./dragSwap";
import { isImageTarget } from "../core/embed";
import { iconButton } from "./iconButton";
import type { PanelContext } from "./panelContext";
import type { Block } from "./panelSource";
import { windowOf } from "../dom";

/** The sort menu, in the words and groups of Obsidian's file explorer. */
const SORT_MENU: [TrayOrder, string][][] = [
  [["name-az", "File name (A to Z)"], ["name-za", "File name (Z to A)"]],
  [["modified-new", "Modified time (new to old)"], ["modified-old", "Modified time (old to new)"]],
  [["created-new", "Created time (new to old)"], ["created-old", "Created time (old to new)"]],
];

/** How far below the tray's visible part (px) the next batch is drawn, so scrolling does not run out. */
const AHEAD = 600;

/** Marks the search box: the editor dialog puts focus there for a new block, and takes it away once images are added. */
export const SEARCH_BOX = "patchwork-search";

/** What the tray keeps between redraws of the dialog. */
export interface TrayState {
  query: string;
  filter: TrayFilter;
  /** Every picture that matches, in order; the first `drawn` of them have a tile. */
  list: TFile[];
  /** What `list` was made for (filter, search, order and note), so a redraw keeps it; "" to list afresh. */
  listed: string;
  drawn: number;
  /** The picture that Tab lands on. */
  focus: number;
  /** How far the tray is scrolled (px). */
  scroll: number;
}

export const newTrayState = (): TrayState => ({ query: "", filter: "all", list: [], listed: "", drawn: 0, focus: 0, scroll: 0 });

/**
 * List the pictures afresh at the next redraw once the vault's images change, or the note's links do (for
 * "In this note"). Returns what stops watching.
 */
export function watchTray(app: App, state: TrayState, sourcePath: () => string): () => void {
  const { vault, metadataCache } = app;
  const changed = (f: TAbstractFile) => { if (isImageTarget(f.path)) state.listed = ""; };
  const inVault = [vault.on("create", changed), vault.on("delete", changed), vault.on("modify", changed),
    vault.on("rename", (f, was) => { if (isImageTarget(was)) state.listed = ""; changed(f); })];
  const links = metadataCache.on("resolve", (f) => { if (state.filter === "note" && f.path === sourcePath()) state.listed = ""; });
  return () => { inVault.forEach((ref) => vault.offref(ref)); metadataCache.offref(links); };
}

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

/** Bring `state.list` up to date: the vault's images, narrowed by the tray's filter and search. */
function listFiles(ctx: PanelContext, state: TrayState): void {
  const sourcePath = ctx.source.sourcePath();
  const order = ctx.getSettings().trayOrder;
  const wanted = JSON.stringify([state.filter, order, state.query, sourcePath]);
  if (state.listed === wanted) return;
  state.listed = wanted;
  const used = ctx.app.metadataCache.resolvedLinks[sourcePath] ?? {};
  state.list = trayPictures(ctx.app.vault.getFiles(), {
    filter: state.filter, order, sourcePath, query: state.query,
    linked: (path) => !!used[path],
    score: (q) => { const match = prepareFuzzySearch(q); return (path) => match(path)?.score ?? null; },
  });
}

/**
 * Draw the tray (heading, device button, filters, search, sort button and pictures) into `parent`. Call
 * `restoreScroll` once it is on the page, to put a redrawn tray back where it was scrolled to.
 */
export function buildTray(parent: HTMLElement, ctx: PanelContext, state: TrayState, o: TrayOptions): { restoreScroll(): void } {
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
      chips.querySelectorAll("button").forEach((x) => { x.removeClass("is-selected"); x.setAttribute("aria-pressed", "false"); });
      c.addClass("is-selected");
      c.setAttribute("aria-pressed", "true");
      restart();
    });
  };
  chip("all", "All");
  chip("note", "In this note");
  chip("folder", "This folder");
  const find = parent.createDiv({ cls: "patchwork-tray-find" });
  const search = find.createEl("input", { type: "search", placeholder: "Search images" });
  search.addClass(SEARCH_BOX);
  search.setAttribute("aria-label", "Search images");
  search.value = state.query;
  search.addEventListener("input", () => { state.query = search.value; restart(); });
  const sort = iconButton(find, "lucide-sort-asc", "Sort", () => {
    const menu = new Menu();
    const now = ctx.getSettings().trayOrder;
    SORT_MENU.forEach((group, i) => {
      if (i) menu.addSeparator();
      for (const [order, title] of group) {
        menu.addItem((item) => item.setTitle(title).setChecked(order === now).onClick(() => { ctx.setTrayOrder(order); restart(); }));
      }
    });
    menu.onHide(() => { justClosed = true; windowOf(sort).setTimeout(() => { justClosed = false; }); });
    const r = sort.getBoundingClientRect();
    menu.showAtPosition({ x: r.left, y: r.bottom + 4 }, sort.ownerDocument);
  });
  sort.setAttribute("aria-haspopup", "menu");
  // Escape closes the menu before the key gets here: it must not close the dialog as well.
  let justClosed = false;
  sort.addEventListener("keydown", (e) => { if (e.key === "Escape" && justClosed) e.stopPropagation(); });
  const count = parent.createDiv({ cls: "patchwork-tray-count" });
  count.setAttribute("role", "status");
  const grid = parent.createDiv({ cls: "patchwork-tray-grid" });
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "Images in your vault (arrow keys move between them)");
  // The tiles come first in the grid, in order, so a tile's place in the list is its place in the grid.
  const tileAt = (i: number) => grid.children[i] as HTMLElement;
  grid.addEventListener("keydown", (e) => {
    const at = Number((e.target as HTMLElement).dataset.tile ?? -1);
    if (at < 0 || e.altKey || e.metaKey || e.ctrlKey) return;
    const top = tileAt(0).offsetTop;
    let cols = 1;
    while (cols < state.drawn && tileAt(cols).offsetTop === top) cols++;
    const to = gridStep(at, e.key, state.list.length, cols);
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    draw(to + 1);
    tileAt(to).focus();
  });
  grid.addEventListener("focusin", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-tile]");
    if (!t) return;
    tileAt(state.focus).tabIndex = -1;
    state.focus = Number(t.dataset.tile);
    t.tabIndex = 0;
  });
  grid.addEventListener("scroll", () => { if (grid.isConnected) state.scroll = grid.scrollTop; });

  const used = new Set(o.block.spans.map((s) => ctx.source.fileFor(s)?.path));
  const addTile = (f: TFile, i: number) => {
    const t = createEl("button", { cls: "patchwork-imgtile" });
    t.type = "button";
    t.dataset.tile = String(i);
    t.tabIndex = i === state.focus ? 0 : -1;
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
    end.before(t);
  };

  // An empty mark after the last tile: when it comes near the visible part, the next batch is drawn.
  const end = grid.createDiv({ cls: "patchwork-tray-end" });
  const nearEnd = new (windowOf(ctx.source.page).IntersectionObserver)((entries) => {
    if (entries[entries.length - 1].isIntersecting) draw(state.drawn + 1);
  }, { root: grid, rootMargin: `0px 0px ${AHEAD}px 0px` });
  ctx.addCleanup(() => nearEnd.disconnect());

  /** Draw tiles, in whole batches, until there are `want` of them (or no more pictures). */
  const draw = (want: number) => {
    const from = state.drawn;
    if (want <= from) return;
    state.drawn = trayCount(state.list.length, want);
    for (let i = from; i < state.drawn; i++) addTile(state.list[i], i);
    // Watched afresh after each batch: the observer reports a mark once, and one batch may not fill the tray.
    nearEnd.unobserve(end);
    if (state.drawn < state.list.length) nearEnd.observe(end);
  };

  /** List the pictures, with at least `want` of them drawn. */
  const fill = (want: number) => {
    grid.replaceChildren(end);
    listFiles(ctx, state);
    state.drawn = 0;
    state.focus = Math.max(0, Math.min(state.focus, state.list.length - 1));
    const n = state.list.length;
    count.setText(n ? `${n.toLocaleString()} image${n === 1 ? "" : "s"}` : "No images found.");
    draw(Math.max(want, state.focus + 1));
  };
  /** The list changed (its filter, search or order): start again from its top. */
  const restart = () => {
    state.focus = 0;
    state.scroll = 0;
    // The dialog was redrawn while the sort menu was open: this tray is no longer the one on the page.
    if (!grid.isConnected) { state.drawn = 0; ctx.scheduleRender(); return; }
    fill(1);
    grid.scrollTop = 0;
  };
  fill(state.drawn);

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
  return { restoreScroll: () => { grid.scrollTop = state.scroll; } };
}
