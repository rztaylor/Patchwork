// The plugin's commands. The toolbar, the picture menu and a click on a picture need a mouse, but
// a keyboard user's cursor can reach a block's lines: most commands act on the picture, gallery or
// collage at the cursor, and each is offered only where it would do something.
import { type Editor, MarkdownView, Notice } from "obsidian";
import { BLOCK_KINDS, blockAt, type BlockKind, shownPictures } from "../core/block";
import { shownCaption } from "../core/caption";
import { alignChoicesAt, alignEditAt, galleriesWhenOn } from "../core/float";
import { lightboxPicks, spanIndexAt } from "../core/keyboard";
import { editorIndex } from "../livePreview/docLines";
import { showGalleryLines } from "../livePreview/gallery";
import { findEmbedSpans } from "../core/embed";
import { applyPictureAction, movePicture, type PictureAction } from "../core/regroup";
import type { NoteIndex } from "../core/noteIndex";
import { pictureAtCursor } from "../core/noteLines";
import { textChange } from "../core/textChange";
import { openLightbox, type LightboxEntry } from "../lightbox/lightbox";
import type PatchworkPlugin from "../main";
import { mayActIn } from "../noteOff";
import { editorView, invertsInDark, resolveImage } from "../obsidian";
import type { Dialogs } from "./dialogs";
import { ALIGN_ACTIONS, EDIT_BLOCK, EDIT_PICTURE, REGROUP_ACTIONS, type AlignValue } from "./pictureActions";
import { openSettingsAtCursor } from "./settingsPopover";

interface CursorBlock {
  view: MarkdownView;
  kind: BlockKind;
  /** Offset of the block's first character, and its text. */
  from: number;
  text: string;
}

/**
 * The note a command at the cursor would act in, as its view and the note as read; null in any
 * other kind of view and in a note Patchwork may not act in. Every command at the cursor starts here.
 */
function noteAtCursor(editor: Editor, view: unknown): { view: MarkdownView; note: NoteIndex } | null {
  if (!(view instanceof MarkdownView)) return null;
  const note = editorIndex(editor);
  return mayActIn(note.lines) ? { view, note } : null;
}

/** The gallery or collage at the cursor, in a note Patchwork is on for; null if there is none. */
function blockAtCursor(plugin: PatchworkPlugin, editor: Editor, v: unknown): CursorBlock | null {
  const found = noteAtCursor(editor, v);
  if (!found || !found.view.file) return null;
  const { view, note } = found;
  const b = blockAt(note, editor.getCursor().line, plugin.settings.sameLine);
  if (!b || (b.kind === "gallery" && !plugin.settings.enabled)) return null;
  return { view, kind: b.kind, from: editor.posToOffset({ line: b.startLine, ch: 0 }), text: b.text };
}

/** Open the block's pictures in the lightbox, starting at the one at (or before) the cursor. */
function viewBlock(plugin: PatchworkPlugin, editor: Editor, b: CursorBlock): void {
  const spans = shownPictures(b.kind, b.text);
  const at = spanIndexAt(spans, editor.posToOffset(editor.getCursor()) - b.from);
  const files = spans.map((span) => resolveImage(plugin.app, span.embed.target, b.view.file!.path));
  const { picks, start } = lightboxPicks(files.map((f) => f !== null), at);
  const entries: LightboxEntry[] = picks.map((i) => {
    const file = files[i]!;
    const caption = shownCaption(spans[i].embed.params.caption);
    return { src: plugin.app.vault.getResourcePath(file), caption, name: caption ?? file.name, invert: invertsInDark(spans[i].embed.target) };
  });
  if (!entries.length) { new Notice("None of these images were found in the vault."); return; }
  openLightbox(b.view.containerEl.ownerDocument, entries, start);
}

export function registerCommands(plugin: PatchworkPlugin, dialogs: Dialogs): void {
  plugin.addCommand({
    id: "toggle-note",
    name: "Turn on or off in this note",
    checkCallback: (checking) => {
      const file = plugin.app.workspace.getActiveFile();
      if (!file) return false;
      if (!checking) void plugin.setNoteEnabled(file, !plugin.noteEnabled(file));
      return true;
    },
  });

  // Keyboard route to aligning a picture (the picture menu): Live Preview pictures are not Tab stops, but the cursor
  // can reach a picture's line. Each command is offered only when it would change that picture.
  // Registered in the table's order, which is the order the command palette lists them in.
  for (const value of Object.keys(ALIGN_ACTIONS) as AlignValue[]) {
    const align = value === "none" ? null : value;
    plugin.addCommand({
      ...ALIGN_ACTIONS[value].command,
      editorCheckCallback: (checking, editor, view) => {
        const note = noteAtCursor(editor, view)?.note;
        if (!note) return false;
        const s = plugin.settings;
        const cursor = editor.getCursor();
        const edit = alignEditAt(note, cursor.line, cursor.ch, align, s.floatWidth, galleriesWhenOn(s));
        if (!edit) return false;
        if (!checking) editor.replaceRange(edit.insert, { line: edit.line, ch: edit.from }, { line: edit.line, ch: edit.to });
        return true;
      },
    });
  }

  // Keyboard route to the picture menu: each acts on the picture at the cursor, and is offered only
  // where it would change the note. Moving keeps the cursor on the picture, so it can be moved again.
  for (const action of Object.keys(REGROUP_ACTIONS) as PictureAction[]) {
    plugin.addCommand({
      ...REGROUP_ACTIONS[action].command,
      editorCheckCallback: (checking, editor, view) => {
        const note = noteAtCursor(editor, view)?.note;
        if (!note) return false;
        const cursor = editor.getCursor();
        const at = pictureAtCursor(note.lines, cursor.line, cursor.ch);
        if (!at) return false;
        const galleries = galleriesWhenOn(plugin.settings);
        const moved = action === "moveUp" || action === "moveDown" ? movePicture(note, at, galleries, action === "moveUp" ? -1 : 1) : null;
        const after = moved ? moved.lines : applyPictureAction(note, at, action, galleries);
        if (!after) return false;
        if (checking) return true;
        const change = textChange(note.lines.join("\n"), after.join("\n"));
        if (!change) return true;
        editor.replaceRange(change.insert, editor.offsetToPos(change.from), editor.offsetToPos(change.to));
        if (moved) editor.setCursor({ line: moved.line, ch: 0 });
        return true;
      },
    });
  }

  for (const what of ["images", ...BLOCK_KINDS] as const) {
    plugin.addCommand({
      id: `insert-${what}`,
      name: `Insert ${what}`,
      editorCallback: (editor, view) => {
        if (view instanceof MarkdownView) dialogs.newBlock(editor, view, what);
      },
    });
  }

  plugin.addCommand({
    ...EDIT_PICTURE.command,
    editorCheckCallback: (checking, editor, view) => {
      const cm = editorView(editor);
      const note = noteAtCursor(editor, view)?.note;
      if (!cm || !note) return false;
      const cursor = editor.getCursor();
      const at = pictureAtCursor(note.lines, cursor.line, cursor.ch);
      // Only a single picture: one that can be aligned (not in a gallery, list, quote or table).
      if (!at || !alignChoicesAt(note, at.line, at.index, plugin.settings.floatWidth, galleriesWhenOn(plugin.settings))) return false;
      if (!checking) dialogs.editPicture(cm, editor.posToOffset({ line: at.line, ch: findEmbedSpans(note.lines[at.line])[at.index].from }));
      return true;
    },
  });

  plugin.addCommand({
    ...EDIT_BLOCK.command,
    editorCheckCallback: (checking, editor, view) => {
      // Obsidian's editor wraps a CodeMirror view, which the editor dialog works on.
      const cm = editorView(editor);
      const b = cm ? blockAtCursor(plugin, editor, view) : null;
      if (!b || !cm) return false;
      if (!checking) dialogs.editBlock(cm, b.from);
      return true;
    },
  });
  plugin.addCommand({
    id: "lines-at-cursor",
    name: "Show the lines of the gallery at the cursor",
    editorCheckCallback: (checking, editor, view) => {
      const cm = editorView(editor);
      const b = cm ? blockAtCursor(plugin, editor, view) : null;
      if (!b || !cm || b.kind !== "gallery") return false;
      if (!checking) showGalleryLines(cm, b.from);
      return true;
    },
  });
  plugin.addCommand({
    id: "settings-at-cursor",
    name: "Show the settings of the gallery or collage at the cursor",
    editorCheckCallback: (checking, editor, view) => {
      const cm = editorView(editor);
      const b = cm ? blockAtCursor(plugin, editor, view) : null;
      if (!b || !cm) return false;
      if (!checking) openSettingsAtCursor(plugin, cm, { kind: b.kind, from: b.from, to: b.from + b.text.length, file: b.view.file });
      return true;
    },
  });
  plugin.addCommand({
    id: "view-at-cursor",
    name: "Show the gallery or collage at the cursor in the image viewer",
    editorCheckCallback: (checking, editor, view) => {
      const b = plugin.settings.lightbox ? blockAtCursor(plugin, editor, view) : null;
      // A collage may show no picture: its only one is in its title, which is hidden (PAT-257).
      if (!b || !shownPictures(b.kind, b.text).length) return false;
      if (!checking) viewBlock(plugin, editor, b);
      return true;
    },
  });
}
