// The plugin's two dialogs, the editor dialog (galleries and collages) and the Picture dialog (one single
// picture), of which only one is open at a time (PAT-160). Every way of opening one (toolbar, picture
// menu, a drop onto a collage, commands) goes through here, which closes the other first. None opens on a block or picture in a note Patchwork
// is off for; starting a new block is not held back, as it is plain markdown either way.
import type { Editor, MarkdownView } from "obsidian";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import { docLines } from "../livePreview/docLines";
import type { CollageDrop } from "./collageDropSource";
import type { NewBlock } from "./draftSource";
import type { EditPanelController } from "./editPanel";
import { mayActIn } from "../noteOff";
import type { PictureDialogController } from "./pictureDialog";

/** Whether Patchwork may act in the note `view` shows. */
const mayOpen = (view: EditorView): boolean => mayActIn(docLines(view.state.doc));

export class Dialogs {
  /** Where a dialog is about to open, while the one open before it closes. */
  private opening: { view: EditorView; pos: number } | null = null;

  constructor(private panel: EditPanelController, private pictures: PictureDialogController) {}

  /** Edit the gallery or collage at `pos`. In the same editor the image tray stays as it was. */
  editBlock(view: EditorView, pos: number): void {
    if (!mayOpen(view)) return;
    const tray = this.panel.trayIn(view);
    this.panel.open(view, this.closeBefore(view, pos), tray);
  }

  /** Edit the single picture at `pos`. */
  editPicture(view: EditorView, pos: number): void {
    if (!mayOpen(view)) return;
    this.pictures.open(view, this.closeBefore(view, pos));
  }

  /**
   * Close the dialog that is open, and return where `pos` is after that: closing writes a caption or focus
   * point that was waiting, which can move everything below it.
   */
  private closeBefore(view: EditorView, pos: number): number {
    const at = this.opening = { view, pos };
    try { this.close(); } finally { this.opening = null; }
    return at.pos;
  }

  /** Start new images, a gallery or a collage in the editor dialog. */
  newBlock(editor: Editor, view: MarkdownView, what: NewBlock): void { this.pictures.close(); this.panel.openDraft(editor, view, what); }

  /** Open the editor dialog on a collage a picture was dropped onto. */
  collageDrop(drop: CollageDrop): void {
    if (!mayOpen(drop.view)) return;
    this.pictures.close();
    this.panel.openCollageDrop(drop);
  }

  /** The most pictures a collage layout holds. */
  maxCollageCount(): number { return this.panel.maxCollageCount(); }

  /** Keep an open dialog pinned to its block as the note changes. */
  onUpdate(u: ViewUpdate): void {
    if (this.opening?.view === u.view) this.opening.pos = u.changes.mapPos(this.opening.pos, -1);
    this.panel.onUpdate(u);
    this.pictures.onUpdate(u);
  }

  /** Close an open dialog whose note is no longer shown. */
  closeIfLeft(): void { this.panel.closeIfLeft(); this.pictures.closeIfLeft(); }

  /**
   * Obsidian is about to quit: write what waits in an open dialog. Not if the note has changes in another tab that
   * are not in the dialog's yet: Obsidian then saves both, and one would undo the other.
   */
  beforeQuit(): void { this.panel.beforeQuit(); this.pictures.beforeQuit(); }

  close(): void { this.panel.close(); this.pictures.close(); }
}
