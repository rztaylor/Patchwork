// Where what draws on the page (the gallery widget, a collage, the picture menu, a drag) asks for the editor
// dialog, the Picture dialog, the settings popover or a drop onto a collage without importing them: `main.ts`
// sets who answers. Also finds a drawn collage's place in the note, and shows its source.
import type { BlockKind } from "../core/block";
import { EditorView } from "@codemirror/view";
import { EDITOR } from "../gallery/embeds";
import type { CollageDrop } from "./collageDropSource";

export interface BlockRef { view: EditorView; pos: number }

let handler: ((ref: BlockRef) => void) | null = null;
export function setEditHandler(fn: ((ref: BlockRef) => void) | null): void { handler = fn; }
export function requestEdit(ref: BlockRef): void { handler?.(ref); }

let pictureHandler: ((ref: BlockRef) => void) | null = null;
export function setPictureEditHandler(fn: ((ref: BlockRef) => void) | null): void { pictureHandler = fn; }
/** Open the Picture dialog on the single picture whose embed starts at `ref.pos`. */
export function requestPictureEdit(ref: BlockRef): void { pictureHandler?.(ref); }

/**
 * Dropping a dragged picture onto a collage (PAT-156): how many pictures a collage can hold at most, and
 * opening the editor on a draft of the collage with the picture added.
 */
export interface CollageDropHandler {
  maxCount(): number;
  open(drop: CollageDrop): void;
}
let collageDropHandler: CollageDropHandler | null = null;
export function setCollageDropHandler(h: CollageDropHandler | null): void { collageDropHandler = h; }
export function collageDrops(): CollageDropHandler | null { return collageDropHandler; }

/** Put the cursor at the block so Live Preview shows its plain markdown. */
export function revealSource(ref: BlockRef): void {
  ref.view.dispatch({ selection: { anchor: ref.pos } });
  ref.view.focus();
}

/** Resolve a rendered collage (a DOM element inside the editor) to its place in the note. */
export function refFromCollage(callout: HTMLElement): BlockRef | null {
  const dom = callout.closest<HTMLElement>(EDITOR);
  const view = dom ? EditorView.findFromDOM(dom) : null;
  if (!view) return null;
  return { view, pos: view.posAtDOM(callout) };
}

export interface SettingsRequest {
  anchor: HTMLElement;
  kind: BlockKind;
  view?: EditorView;
  /** Position of the block in the note (a collage's overrides are written to its header there). */
  pos?: number;
  /** The rendered block, for previewing a change while a slider is being dragged. */
  blockEl?: HTMLElement;
}

let settingsHandler: ((req: SettingsRequest) => void) | null = null;
export function setSettingsHandler(fn: ((req: SettingsRequest) => void) | null): void { settingsHandler = fn; }
export function requestSettings(req: SettingsRequest): void { settingsHandler?.(req); }
