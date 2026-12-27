// What the parts of the editor dialog (`editPanel.ts`) share: the block's source, its known picture
// shapes and the dialog's own actions. The tray, the Position view, the previews and the side controls
// each take this instead of reaching into the dialog.
import { setIcon, type App } from "obsidian";
import type { TrayOrder } from "../core/files";
import type { PendingSave } from "../core/pendingSave";
import type { PatchworkSettings } from "../core/settings";
import type { CollageGeometry, Template } from "../core/templates";
import type { HeadOptions } from "./dialogShell";
import type { Block, PanelSource } from "./panelSource";

/** Fallback width for estimating gallery tile shapes when the editor has no measurable width. */
export const GALLERY_PREVIEW_WIDTH = 700;

export interface PanelContext {
  readonly app: App;
  /** The note's block, or a new one. */
  readonly source: PanelSource;
  readonly templates: Template[];
  getSettings(): PatchworkSettings;
  /** Remember the image tray's order for the next time the dialog opens. */
  setTrayOrder(order: TrayOrder): void;
  /** True for a new block that is not in the note yet. */
  readonly isDraft: boolean;
  /** True while a new block is being inserted: buttons that write are disabled. */
  readonly saving: boolean;
  /** Each picture's shape (width / height) by link target, filled in as pictures load. */
  readonly aspects: Map<string, number>;
  /** Rewrite the block's text as one undo step, leaving its pictures in their places. */
  edit(fn: (text: string) => string): void;
  /**
   * Rewrite the picture drawn as number `i`, as one undo step. The note may have changed since the dialog
   * was drawn, so `fn` is given the picture's index now; nothing is written if it cannot be told.
   */
  editPicture(i: number, fn: (text: string, i: number) => string): void;
  /** The dialog's one waiting save: a caption being typed, or a focus point not written yet. */
  readonly pending: PendingSave;
  history(kind: "undo" | "redo"): void;
  /** Close at the user's request (a new block with images asks first). */
  requestClose(): void;
  /** Redraw on the next frame, or once a press or a caption being typed has ended. */
  scheduleRender(): void;
  /** Run `fn` when the dialog next redraws or closes. */
  addCleanup(fn: () => void): void;
  /** The collage's layout, worked out exactly as the page does. */
  geometry(b: Block): CollageGeometry;
  /** A title row in the dialog's own style, with Undo, Redo and Close. */
  head(o: HeadOptions): HTMLElement;
}

/** A small icon button for the dialog's head (undo, redo, close, back). */
export function iconButton(parent: HTMLElement, icon: string, label: string, onClick: () => void): HTMLButtonElement {
  const btn = parent.createEl("button", { cls: "patchwork-tb-btn" });
  btn.type = "button";
  btn.title = label;
  btn.setAttribute("aria-label", label);
  setIcon(btn, icon);
  btn.addEventListener("click", onClick);
  return btn;
}

