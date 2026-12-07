// The plugin's commands. The toolbar, the alignment buttons and a click on a picture need a mouse, but
// a keyboard user's cursor can reach a block's lines: most commands act on the picture, gallery or
// collage at the cursor, and each is offered only where it would do something.
import { type Editor, MarkdownView, Notice } from "obsidian";
import { blockAt } from "../core/block";
import { shownCaption } from "../core/caption";
import { alignEditAt, galleriesWhenOn, type Align } from "../core/float";
import { lightboxPicks, spanIndexAt } from "../core/keyboard";
import { findEmbedSpans } from "../core/params";
import { openLightbox, type LightboxEntry } from "../lightbox/lightbox";
import type PatchworkPlugin from "../main";
import { editorView, resolveImage } from "../obsidian";
import type { EditPanelController } from "./editPanel";
import { openSettingsAtCursor } from "./settingsPopover";

interface CursorBlock {
  view: MarkdownView;
  kind: "collage" | "gallery";
  /** Offset of the block's first character, and its text. */
  from: number;
  text: string;
}

/** The gallery or collage at the cursor, in a note Patchwork is on for; null if there is none. */
function blockAtCursor(plugin: PatchworkPlugin, editor: Editor, view: unknown): CursorBlock | null {
  if (!(view instanceof MarkdownView) || !view.file || !plugin.noteEnabled(view.file)) return null;
  const lines = editor.getValue().split("\n");
  const b = blockAt(lines, editor.getCursor().line, plugin.settings.sameLine);
  if (!b || (b.kind === "gallery" && !plugin.settings.enabled)) return null;
  return { view, kind: b.kind, from: editor.posToOffset({ line: b.startLine, ch: 0 }), text: b.text };
}

/** Open the block's pictures in the lightbox, starting at the one at (or before) the cursor. */
function viewBlock(plugin: PatchworkPlugin, editor: Editor, b: CursorBlock): void {
  const spans = findEmbedSpans(b.text);
  const at = spanIndexAt(spans, editor.posToOffset(editor.getCursor()) - b.from);
  const files = spans.map((span) => resolveImage(plugin.app, span.embed.target, b.view.file!.path));
  const { picks, start } = lightboxPicks(files.map((f) => f !== null), at);
  const entries: LightboxEntry[] = picks.map((i) => {
    const file = files[i]!;
    const caption = shownCaption(spans[i].embed.params.caption);
    return { src: plugin.app.vault.getResourcePath(file), caption, name: caption ?? file.name };
  });
  if (!entries.length) { new Notice("None of these images were found in the vault."); return; }
  openLightbox(b.view.containerEl.ownerDocument, entries, start);
}

export function registerCommands(plugin: PatchworkPlugin, panel: EditPanelController): void {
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

  // Keyboard route to the alignment buttons: Live Preview pictures are not Tab stops, but the cursor
  // can reach a picture's line. Each command is offered only when it would change that picture.
  const floatCommand = (id: string, name: string, align: Align | null) => plugin.addCommand({
    id, name,
    editorCheckCallback: (checking, editor, view) => {
      if (!(view instanceof MarkdownView) || !plugin.noteEnabled(view.file)) return false;
      const s = plugin.settings;
      const cursor = editor.getCursor();
      const edit = alignEditAt(editor.getValue().split("\n"), cursor.line, cursor.ch, align, s.floatWidth, galleriesWhenOn(s));
      if (!edit) return false;
      if (!checking) editor.replaceRange(edit.insert, { line: edit.line, ch: edit.from }, { line: edit.line, ch: edit.to });
      return true;
    },
  });
  floatCommand("float-left-at-cursor", "Float the picture at the cursor left", "left");
  floatCommand("float-right-at-cursor", "Float the picture at the cursor right", "right");
  floatCommand("center-at-cursor", "Centre the picture at the cursor", "center");
  floatCommand("float-none-at-cursor", "Stop floating or centring the picture at the cursor", null);

  for (const kind of ["collage", "gallery"] as const) {
    plugin.addCommand({
      id: `insert-${kind}`,
      name: `Insert ${kind}`,
      editorCallback: (editor, view) => {
        if (view instanceof MarkdownView) panel.openDraft(editor, view, kind);
      },
    });
  }

  plugin.addCommand({
    id: "edit-at-cursor",
    name: "Edit the gallery or collage at the cursor",
    editorCheckCallback: (checking, editor, view) => {
      // Obsidian's editor wraps a CodeMirror view, which the editor dialog works on.
      const cm = editorView(editor);
      const b = cm ? blockAtCursor(plugin, editor, view) : null;
      if (!b || !cm) return false;
      if (!checking) panel.open(cm, b.from);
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
      if (!b) return false;
      if (!checking) viewBlock(plugin, editor, b);
      return true;
    },
  });
}
