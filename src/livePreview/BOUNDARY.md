# livePreview

CodeMirror integration for auto-galleries: the state field and block widget, and showing source while the cursor is in a run. Also finds the pictures Obsidian draws that can float (`float.ts`): shows floated ones at their width and side, gives each the alignment buttons and a floated one the hint, and turns a button click into an edit of the note.

- Not here: row layout (`gallery/`), parsing (`core/`), collage rendering (`collage/`).
- Depends on: `core/`, `gallery/`, `float/` for styling floated pictures, and `ui/` only for the toolbar, `editBridge` and the alignment buttons and hint (`floatControls.ts`).
