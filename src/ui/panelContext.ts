// What the parts of the editor dialog (`editPanel.ts`) share: the block's source, its known picture
// shapes and the dialog's own actions. The tray, the Position view, the previews and the side controls
// each take this instead of reaching into the dialog.
import { setIcon, type App } from "obsidian";
import type { PatchworkSettings } from "../core/settings";
import type { CollageGeometry, Template } from "../core/templates";
import type { Side } from "./dragSwap";
import type { Block, PanelSource } from "./panelSource";

/** The fewest images a gallery or collage in the note keeps. */
export const MIN_IMAGES = 2;

/** Fallback width for estimating gallery tile shapes when the editor has no measurable width. */
export const GALLERY_PREVIEW_WIDTH = 700;

export interface PanelContext {
  readonly app: App;
  /** The note's block, or a new one. */
  readonly source: PanelSource;
  readonly templates: Template[];
  getSettings(): PatchworkSettings;
  /** True for a new block that is not in the note yet. */
  readonly isDraft: boolean;
  /** True while a new block is being inserted: buttons that write are disabled. */
  readonly saving: boolean;
  /** Each picture's shape (width / height) by link target, filled in as pictures load. */
  readonly aspects: Map<string, number>;
  /** Rewrite the block's text as one undo step. */
  edit(fn: (text: string) => string): void;
  history(kind: "undo" | "redo"): void;
  /** Close at the user's request (a new block with images asks first). */
  requestClose(): void;
  /** Redraw on the next frame. */
  scheduleRender(): void;
  /** Run `fn` when the dialog next redraws or closes. */
  addCleanup(fn: () => void): void;
  /** The collage's layout, worked out exactly as the page does. */
  geometry(b: Block): CollageGeometry;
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

/** The gap a drop lands in: before slot i, or after it. */
export function gapOf(i: number, side: Side | undefined): number { return side === "after" ? i + 1 : i; }
