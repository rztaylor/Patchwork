# livePreview

Patchwork's part of Obsidian's Live Preview editor, as CodeMirror extensions:

- galleries drawn in place of their lines, and the keys that work in them (`gallery.ts`). A gallery stays drawn, outlined, while the cursor is in it; its lines show only on request or when typed in;
- finding the single pictures Obsidian draws, to style them and add their button and drag grip (`float.ts`);
- dragging a picture through the note (`pictureDrag.ts`): measuring, painting and applying the drop;
- marking the editor of a note that is off (`noteSwitch.ts`), and moving the cursor beside a block opened in the lightbox (`lightboxCursor.ts`).

- Not here: gallery layout (`gallery/`), how a single picture is styled (`float/`), what a drag aims at and other rules (`core/`), collages (`collage/`).
- Depends on: `core/`, `float/`, `gallery/`, `ui/` (controls on the page, the drag gesture, the edit bridge), `obsidian.ts`, `dom.ts`, `obsidian`, `@codemirror/`.
- Used by: `main.ts`, `ui/` (showing a gallery's lines).
- Whatever needs the whole note asks `docLines.ts`, which reads each version of it once.
