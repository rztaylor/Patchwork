// A tiny meeting point so DOM code (gallery widget, collage renderer) can ask for the editor
// panel without importing it, and so both can reveal a block's source.
import { EditorView } from "@codemirror/view";
import { type App, MarkdownView } from "obsidian";

export interface BlockRef { view: EditorView; pos: number }

let handler: ((ref: BlockRef) => void) | null = null;
export function setEditHandler(fn: ((ref: BlockRef) => void) | null): void { handler = fn; }
export function requestEdit(ref: BlockRef): void { handler?.(ref); }

/** Put the cursor at the block so Live Preview shows its plain markdown (a collage's whole callout). */
export function revealSource(ref: BlockRef): void {
  ref.view.dispatch({ selection: { anchor: ref.pos } });
  ref.view.focus();
}

/**
 * Show a gallery's markdown. Live Preview draws a picture on every image line the cursor is not on, so
 * only Source mode shows all of a gallery's lines as text: switch the note to it, with the cursor at the
 * gallery. The note stays in Source mode until it is switched back, as with Obsidian's own command.
 */
export function revealSourceMode(app: App, ref: BlockRef): void {
  const leaf = app.workspace.getLeavesOfType("markdown").find((l) => l.view.containerEl.contains(ref.view.dom));
  const view = leaf?.view;
  if (!leaf || !(view instanceof MarkdownView)) { revealSource(ref); return; }
  const placeCursor = () => {
    const at = view.editor.offsetToPos(ref.pos);
    view.editor.setCursor(at);
    view.editor.scrollIntoView({ from: at, to: at }, true);
    view.editor.focus();
  };
  if (view.getState().source === true) { placeCursor(); return; }
  // Obsidian's own command, so its status bar shows the new mode; it acts on the active note.
  app.workspace.setActiveLeaf(leaf, { focus: true });
  const commands = (app as unknown as { commands?: { executeCommandById?: (id: string) => boolean } }).commands;
  if (commands?.executeCommandById?.("editor:toggle-source")) {
    const win = ref.view.dom.ownerDocument.defaultView ?? window;
    win.requestAnimationFrame(placeCursor);
  } else {
    void view.setState({ ...view.getState(), mode: "source", source: true }, { history: false }).then(placeCursor);
  }
}

/** Resolve a rendered collage (a DOM element inside the editor) to its place in the note. */
export function refFromCollage(callout: HTMLElement): BlockRef | null {
  const dom = callout.closest<HTMLElement>(".cm-editor");
  const view = dom ? EditorView.findFromDOM(dom) : null;
  if (!view) return null;
  return { view, pos: view.posAtDOM(callout) };
}

export interface SettingsRequest {
  anchor: HTMLElement;
  kind: "gallery" | "collage";
  view?: EditorView;
  /** Position of the block in the note (a collage's overrides are written to its header there). */
  pos?: number;
  /** The rendered block, for previewing a change while a slider is being dragged. */
  blockEl?: HTMLElement;
}

let settingsHandler: ((req: SettingsRequest) => void) | null = null;
export function setSettingsHandler(fn: ((req: SettingsRequest) => void) | null): void { settingsHandler = fn; }
export function requestSettings(req: SettingsRequest): void { settingsHandler?.(req); }
