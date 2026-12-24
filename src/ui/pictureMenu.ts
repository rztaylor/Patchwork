// The picture menu: Patchwork's actions for one picture in Live Preview, from the smallest change to
// the largest and then the destructive one: align and size a single picture, split or join blocks, edit
// the picture or its block, remove it from its block. Moving a picture is done by dragging its grip
// (and by commands), so the menu has no move items (PAT-157). They are added to
// the menu Obsidian already shows on a right-click or tap-and-hold, so its own items (Copy image, Open,
// Rename and the rest) stay. A collage picture, whose menu is Obsidian's callout menu, gets the picture
// menu on its own, as does a single picture's Patchwork button.
import { type App, type EventRef, Menu, type TAbstractFile } from "obsidian";
import { EditorView } from "@codemirror/view";
import { readBlockLines, type BlockKind } from "../core/block";
import { kindInfo } from "./blockKinds";
import { alignChoicesAt, galleriesWhenOn, type Align, type LineEdit } from "../core/float";
import { isDisabledByFrontmatter } from "../core/noteSettings";
import type { TemplateCount } from "../core/arrange";
import { MENU_ACTIONS, pictureActions, pictureBlockKind, removeFromBlock, type MenuAction } from "../core/regroup";
import { pictureAtCursor, pictureInBlock, type PictureRef } from "../core/noteLines";
import { OWN_EDIT, textChange } from "../core/textChange";
import type { PatchworkSettings } from "../core/settings";
import { COLLAGE_CALLOUT, IMAGE_EMBED, notePlace } from "../gallery/embeds";
import { findEmbedSpans } from "../core/params";
import { PATCHWORK_ICON } from "./icons";
import { refFromCollage, requestEdit, requestPictureEdit } from "./editBridge";
import { isHTMLElement } from "../dom";
import { sectionBeforeDanger } from "../obsidian";

/** The section Patchwork's entry takes in one of Obsidian's menus. */
const PATCHWORK_SECTION = "patchwork";

// Not in obsidian.d.ts: Obsidian's own menus use it ("Paragraph", "Copy path"). Checked before use, so
// a future Obsidian without it gets flat items instead (PAT-136).
declare module "obsidian" {
  interface MenuItem {
    setSubmenu?(): Menu;
  }
}

const ICONS: Record<MenuAction, string> = {
  split: "scissors",
  joinAbove: "merge",
  joinBelow: "merge",
};

function label(action: MenuAction, kind: BlockKind | "single"): string {
  switch (action) {
    case "split": return `Split ${kind === "single" ? "gallery" : kindInfo(kind).noun} before this picture`;
    case "joinAbove": return kind === "gallery" ? "Join gallery with the pictures above" : "Join with the pictures above";
    case "joinBelow": return kind === "gallery" ? "Join gallery with the pictures below" : "Join with the pictures below";
  }
}

const ALIGN_ITEMS: Record<Align | "none", { title: string; icon: string }> = {
  left: { title: "Float left", icon: "patchwork-float-left" },
  center: { title: "Centre", icon: "patchwork-center" },
  right: { title: "Float right", icon: "patchwork-float-right" },
  none: { title: "Don't float or centre", icon: "patchwork-no-align" },
};

/** One menu item: an action, or a group (Width) shown as a submenu where Obsidian has them. */
interface Entry {
  title: string;
  icon?: string;
  section: string;
  checked?: boolean;
  run?: () => void;
  children?: Entry[];
}

/** Every item Patchwork offers for the picture at `at`; empty when there is none. */
function pictureEntries(view: EditorView, at: PictureRef, settings: PatchworkSettings, countOf: TemplateCount): Entry[] {
  const lines = view.state.doc.toString().split("\n");
  if (isDisabledByFrontmatter(lines)) return [];
  const before = lines.join("\n");
  const galleries = galleriesWhenOn(settings);
  const kind = pictureBlockKind(lines, at, galleries);
  // Only if the note is as it was when the menu opened; otherwise the change could land elsewhere.
  const write = (change: { from: number; to: number; insert: string } | null) => () => {
    if (!change || view.state.doc.toString() !== before) return;
    view.dispatch({ changes: change, userEvent: OWN_EDIT });
  };
  const lineChange = (edit: LineEdit | null) => {
    if (!edit) return null;
    const from = view.state.doc.line(edit.line + 1).from;
    return { from: from + edit.from, to: from + edit.to, insert: edit.insert };
  };
  const entries: Entry[] = [];
  const choices = kind === "single" ? alignChoicesAt(lines, at.line, at.index, settings.floatWidth, galleries) : null;
  if (choices) {
    for (const c of choices.align) {
      const { title, icon } = ALIGN_ITEMS[c.value ?? "none"];
      entries.push({ title, icon, section: "patchwork-align", checked: c.current, run: write(lineChange(c.edit)) });
    }
    if (choices.width.length) {
      entries.push({
        title: "Width", icon: "move-horizontal", section: "patchwork-align",
        children: choices.width.map((w) => ({
          title: `${w.value}%${w.value === settings.floatWidth ? " (default)" : ""}`, section: "patchwork-width", checked: w.current, run: write(lineChange(w.edit)),
        })),
      });
    }
  }
  for (const { action, lines: after } of pictureActions(lines, at, galleries, MENU_ACTIONS)) {
    const a = action as MenuAction; // only menu actions were asked for
    entries.push({ title: label(a, kind), icon: ICONS[a], section: "patchwork-regroup", run: write(textChange(before, after.join("\n"))) });
  }
  if (choices) {
    // After the quick choices and Join, as Edit sits in a gallery's menu.
    const span = findEmbedSpans(lines[at.line])[at.index];
    const pos = view.state.doc.line(at.line + 1).from + span.from;
    entries.push({ title: "Edit picture…", icon: "pencil", section: "patchwork-edit", run: () => requestPictureEdit({ view, pos }) });
  }
  if (kind !== "single") {
    const pos = view.state.doc.line(at.line + 1).from;
    entries.push({ title: `Edit ${kindInfo(kind).noun}…`, icon: "pencil", section: "patchwork-edit", run: () => requestEdit({ view, pos }) });
    // Last, on its own: takes the picture out of the note (never the file), as one undo step.
    const removed = removeFromBlock(lines, at, galleries, countOf);
    if (removed) entries.push({ title: `Remove from ${kindInfo(kind).noun}`, icon: "image-minus", section: "patchwork-remove", run: write(textChange(before, removed.join("\n"))) });
  }
  return entries;
}

/** Whether this Obsidian has submenus, asked of an item in a menu that is never shown. */
let submenus: boolean | undefined;
function hasSubmenus(): boolean {
  if (submenus === undefined) new Menu().addItem((item) => { submenus = typeof item.setSubmenu === "function"; });
  return submenus === true;
}

/** Add `entries` to `menu`, a group as a submenu where Obsidian has them, else as its items flat. */
function addEntries(menu: Menu, entries: Entry[], section?: string): void {
  for (const e of entries) {
    if (e.children) {
      if (!hasSubmenus()) {
        addEntries(menu, e.children.map((c) => ({ ...c, title: e.title === "Patchwork" ? c.title : `${e.title} ${c.title}` })), section ?? e.section);
        continue;
      }
      menu.addItem((item) => {
        item.setSection(section ?? e.section).setTitle(e.title);
        if (e.icon) item.setIcon(e.icon);
        const sub = item.setSubmenu?.();
        if (sub) addEntries(sub, e.children ?? []);
      });
      continue;
    }
    menu.addItem((item) => {
      item.setSection(section ?? e.section).setTitle(e.title);
      if (e.icon) item.setIcon(e.icon);
      if (e.checked !== undefined) item.setChecked(e.checked);
      if (e.run) item.onClick(e.run);
    });
  }
}

/**
 * Add the items that apply to the picture at `at` to `menu`. In Obsidian's own menu (`own` false),
 * they always go in a Patchwork submenu, so it is clear they act on Patchwork's block; in a menu of
 * Patchwork's own they are flat. Returns
 * whether anything was added. Each action is one change to the note, so one undo step.
 */
export function addPictureItems(menu: Menu, view: EditorView, at: PictureRef, settings: PatchworkSettings, own = false, countOf: TemplateCount = () => undefined): boolean {
  const entries = pictureEntries(view, at, settings, countOf);
  if (!entries.length) return false;
  if (!own) {
    addEntries(menu, [{ title: "Patchwork", icon: PATCHWORK_ICON, section: PATCHWORK_SECTION, children: entries }]);
  } else {
    addEntries(menu, entries);
  }
  return true;
}

/** Open the picture menu for the picture at `at` on its own, under `anchor` (the picture's Patchwork button). */
export function openPictureMenu(anchor: HTMLElement, view: EditorView, at: PictureRef, settings: PatchworkSettings): void {
  const menu = new Menu();
  if (!addPictureItems(menu, view, at, settings, true)) return;
  const r = anchor.getBoundingClientRect();
  menu.showAtPosition({ x: r.left, y: r.bottom + 4 }, anchor.ownerDocument);
}

/** The picture a gallery cell shows: picture `n` of the gallery drawn in `wrap`. */
function galleryPicture(view: EditorView, wrap: HTMLElement, n: number, sameLine: boolean): PictureRef | null {
  let pos: number;
  try { pos = view.posAtDOM(wrap); } catch { return null; }
  const lines = view.state.doc.toString().split("\n");
  const start = view.state.doc.lineAt(pos).number - 1;
  const block = readBlockLines(lines, start, sameLine);
  return block ? pictureInBlock(lines, block.startLine, block.endLine, n) : null;
}

/** The picture an element Obsidian drew stands for: a collage cell's, by its note order, or a single picture's. */
function drawnPicture(view: EditorView, el: HTMLElement, sameLine: boolean): PictureRef | null {
  const lines = view.state.doc.toString().split("\n");
  const callout = el.closest<HTMLElement>(COLLAGE_CALLOUT);
  if (callout) {
    const ref = refFromCollage(callout);
    const n = notePlace(el);
    if (!ref || n === undefined) return null;
    const block = readBlockLines(lines, view.state.doc.lineAt(ref.pos).number - 1, sameLine);
    return block?.kind === "collage" ? pictureInBlock(lines, block.startLine, block.endLine, n) : null;
  }
  if (el.closest(".callout, .cm-table-widget, .HyperMD-list-line, .HyperMD-quote")) return null;
  let pos: number;
  try { pos = view.posAtDOM(el); } catch { return null; }
  const line = view.state.doc.lineAt(pos);
  return pictureAtCursor(lines, line.number - 1, pos - line.from);
}

/** The picture a right-clicked element in the editor stands for, with its editor. */
function pictureFor(target: HTMLElement, sameLine: boolean): { view: EditorView; at: PictureRef } | null {
  const editorEl = target.closest<HTMLElement>(".cm-editor");
  const view = editorEl ? EditorView.findFromDOM(editorEl) : null;
  if (!view) return null;
  const wrap = target.closest<HTMLElement>(".patchwork-gallery");
  if (wrap) {
    const cell = target.closest(".patchwork-cell");
    const n = cell ? Array.from(wrap.querySelectorAll(".patchwork-cell")).indexOf(cell) : -1;
    const at = n < 0 ? null : galleryPicture(view, wrap, n, sameLine);
    return at ? { view, at } : null;
  }
  // A collage cell may hold only the <img>: its cell carries its place in note order.
  const embed = target.closest<HTMLElement>(`${COLLAGE_CALLOUT} [data-patchwork-index]`) ?? target.closest<HTMLElement>(IMAGE_EMBED);
  const at = embed ? drawnPicture(view, embed, sameLine) : null;
  return at ? { view, at } : null;
}

/**
 * Add Patchwork's items to the menu Obsidian shows on a picture in the editor: its editor menu (on a
 * gallery picture) or its image menu (on a picture it draws), which announces itself as a file menu
 * from a link. Either way the element right-clicked, remembered by a listener on the window, says
 * which picture it was. Returns that listener, for each window to register.
 */
export function registerPictureMenu(app: App, register: (ref: EventRef) => void, settings: () => PatchworkSettings, countOf: TemplateCount): (e: MouseEvent) => void {
  let last: { el: HTMLElement; at: number } | null = null;
  const handled = new WeakSet<Menu>();
  const add = (menu: Menu) => {
    const target = last && Date.now() - last.at < 1000 ? last.el : null;
    if (!target || handled.has(menu)) return;
    handled.add(menu);
    const s = settings();
    const found = pictureFor(target, s.sameLine);
    if (found) addPictureItems(menu, found.view, found.at, s, false, countOf);
  };
  register(app.workspace.on("editor-menu", (menu: Menu) => add(menu)));
  register(app.workspace.on("file-menu", (menu: Menu, _file: TAbstractFile, source: string) => {
    if (source !== "link-context-menu") return;
    // Obsidian's image menu, on a picture it draws, ends with Delete image: Patchwork's entry goes above
    // it, not below. A gallery picture gets the editor menu, which also comes through here for its
    // link and has no Delete: there the entry stays last, where it has always been.
    if (last && !last.el.closest(".patchwork-gallery")) sectionBeforeDanger(menu, PATCHWORK_SECTION);
    add(menu);
  }));
  return (e: MouseEvent) => {
    const t = e.target as Node | null;
    last = isHTMLElement(t) ? { el: t, at: Date.now() } : null;
    // A collage picture gets Obsidian's callout menu, which no plugin can add to: show the picture
    // menu instead (the collage's toolbar still edits it and shows its source).
    if (!last || !last.el.closest(`.cm-editor ${COLLAGE_CALLOUT} [data-patchwork-index]`)) return;
    const s = settings();
    const found = pictureFor(last.el, s.sameLine);
    if (!found) return;
    const menu = new Menu();
    if (!addPictureItems(menu, found.view, found.at, s, true, countOf)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    menu.showAtMouseEvent(e);
  };
}
