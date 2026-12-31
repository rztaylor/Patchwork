# livePreview

Patchwork's part of Obsidian's Live Preview editor, built on CodeMirror:

- galleries drawn in place of their lines (`gallery.ts`), and keeping the collages Obsidian draws in place while the cursor is in them (`collage.ts`). Either stays drawn, outlined; its lines show only on request or when typed in. The rules and keys for both are in `selectedBlock.ts`;
- finding the single pictures Obsidian draws, to style them and add the Patchwork button and drag grip where they belong (`float.ts`);
- wrapping text beside floated pictures (`floatWrap.ts`): the measured space where a wrap ends, and Up and Down on a picture's line. It holds the note's pictures that may float, for `float.ts` too;
- dragging a picture through the note (`pictureDrag.ts`): measuring, painting and applying the drop;
- saying which place in the note something drawn stands for (`drawnPlace.ts`): the one owner of the way from an element to its block and picture, or to nothing when it belongs to an embedded note, canvas or base. Nothing else calls `posAtDOM`;
- marking the editor of a note that is off (`noteSwitch.ts`), and moving the cursor beside a block opened in the lightbox (`lightboxCursor.ts`).

- Not here: gallery layout (`gallery/`), how a single picture is styled (`float/`), what a drag aims at and other rules (`core/`), how a collage is drawn (`collage/`).
- Depends on: `core/`, `float/`, `gallery/`, `ui/` (controls on the page, the drag gesture, the edit bridge), `obsidian.ts`, `dom.ts`, `obsidian`, `@codemirror/`.
- Used by: `main.ts`, `collage/` (where a collage is in the note, showing its lines), `ui/` (those too, reading the open note).
- What needs the whole note takes it from `docLines.ts`, which reads each version of it once. A drag shares that reading, and so does everything in `ui/` that acts on an open note.
