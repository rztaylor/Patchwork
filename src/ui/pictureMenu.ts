// The picture menu: Patchwork's actions for one picture in Live Preview (split or join galleries, take
// a picture out, move a single picture, edit its block), added to the menu Obsidian already shows on a
// right-click, so its own items (Copy image, Open, Rename and the rest) stay. A collage picture, whose
// menu is Obsidian's callout menu, gets the picture menu on its own.
import { type App, type EventRef, Menu, type TAbstractFile } from "obsidian";
import { EditorView } from "@codemirror/view";
import { readBlockLines } from "../core/block";
import { galleriesWhenOn } from "../core/float";
import { isDisabledByFrontmatter } from "../core/noteSettings";
import { pictureActions, pictureAtCursor, pictureBlockKind, pictureInBlock, textChange, type PictureAction, type PictureRef } from "../core/regroup";
import type { PatchworkSettings } from "../core/settings";
import { notePlace } from "../gallery/embeds";
import { refFromCollage, requestEdit } from "./editBridge";

const ICONS: Record<PictureAction, string> = {
  split: "scissors",
  takeOut: "square-arrow-out-down-right",
  joinAbove: "merge",
  joinBelow: "merge",
  moveUp: "arrow-up",
  moveDown: "arrow-down",
};

function label(action: PictureAction, kind: "collage" | "gallery" | "single"): string {
  switch (action) {
    case "split": return kind === "collage" ? "Split collage before this picture" : "Split gallery before this picture";
    case "takeOut": return "Take out of gallery";
    case "joinAbove": return kind === "gallery" ? "Join gallery with the pictures above" : "Join with the pictures above";
    case "joinBelow": return kind === "gallery" ? "Join gallery with the pictures below" : "Join with the pictures below";
    case "moveUp": return "Move picture up";
    case "moveDown": return "Move picture down";
  }
}

/**
 * Add the actions that apply to the picture at `at` to `menu`, in a section of their own. Returns
 * whether anything was added. Each action is one change to the note, so one undo step.
 */
export function addPictureItems(menu: Menu, view: EditorView, at: PictureRef, settings: PatchworkSettings): boolean {
  const lines = view.state.doc.toString().split("\n");
  if (isDisabledByFrontmatter(lines)) return false;
  const galleries = galleriesWhenOn(settings);
  const kind = pictureBlockKind(lines, at, galleries);
  const actions = pictureActions(lines, at, galleries);
  for (const { action, lines: after } of actions) {
    menu.addItem((item) => item.setSection("patchwork").setTitle(label(action, kind)).setIcon(ICONS[action]).onClick(() => {
      // Only if the note is as it was when the menu opened; otherwise the change could land elsewhere.
      const now = view.state.doc.toString();
      if (now !== lines.join("\n")) return;
      const change = textChange(now, after.join("\n"));
      if (change) view.dispatch({ changes: change, userEvent: "input" });
    }));
  }
  if (kind !== "single") {
    const pos = view.state.doc.line(at.line + 1).from;
    menu.addItem((item) => item.setSection("patchwork").setTitle(kind === "collage" ? "Edit collage…" : "Edit gallery…").setIcon("pencil")
      .onClick(() => requestEdit({ view, pos })));
  }
  return actions.length > 0 || kind !== "single";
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
  const callout = el.closest<HTMLElement>('.callout[data-callout^="collage"]');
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
  const embed = target.closest<HTMLElement>('.callout[data-callout^="collage"] [data-patchwork-index]') ?? target.closest<HTMLElement>(".internal-embed.image-embed");
  const at = embed ? drawnPicture(view, embed, sameLine) : null;
  return at ? { view, at } : null;
}

/**
 * Add Patchwork's items to the menu Obsidian shows on a picture in the editor: its editor menu (on a
 * gallery picture) or its image menu (on a picture it draws), which announces itself as a file menu
 * from a link. Either way the element right-clicked, remembered by a listener on the window, says
 * which picture it was. Returns that listener, for each window to register.
 */
export function registerPictureMenu(app: App, register: (ref: EventRef) => void, settings: () => PatchworkSettings): (e: MouseEvent) => void {
  let last: { el: HTMLElement; at: number } | null = null;
  const handled = new WeakSet<Menu>();
  const add = (menu: Menu) => {
    const target = last && Date.now() - last.at < 1000 ? last.el : null;
    if (!target || handled.has(menu)) return;
    handled.add(menu);
    const s = settings();
    const found = pictureFor(target, s.sameLine);
    if (found) addPictureItems(menu, found.view, found.at, s);
  };
  register(app.workspace.on("editor-menu", (menu: Menu) => add(menu)));
  register(app.workspace.on("file-menu", (menu: Menu, _file: TAbstractFile, source: string) => {
    if (source === "link-context-menu") add(menu);
  }));
  return (e: MouseEvent) => {
    const t = e.target as Node | null;
    last = t?.instanceOf(HTMLElement) ? { el: t, at: Date.now() } : null;
    // A collage picture gets Obsidian's callout menu, which no plugin can add to: show the picture
    // menu instead (the collage's toolbar still edits it and shows its source).
    if (!last || !last.el.closest('.cm-editor .callout[data-callout^="collage"] [data-patchwork-index]')) return;
    const s = settings();
    const found = pictureFor(last.el, s.sameLine);
    if (!found) return;
    const menu = new Menu();
    if (!addPictureItems(menu, found.view, found.at, s)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    menu.showAtMouseEvent(e);
  };
}
