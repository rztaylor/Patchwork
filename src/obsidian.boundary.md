# obsidian

Adapter for Obsidian lookups beyond its plain public API (`obsidian.ts`): the CodeMirror view inside an editor, which line an editor draws from (`drawFrom`), the Strict line breaks option, opening this plugin's settings tab, placing a menu section above the destructive one, drawing the cards of open canvases again (`refreshCanvasCards`) (all six not public, each guarded to fail quietly), the vault file an image link points at, the address a picture loads from (in the vault or on the web), whether Obsidian inverts a picture in dark mode (the `#invert` flag, from Obsidian 1.16, with the class that marks one Patchwork draws itself), the view that holds an editor (a note, or a canvas), running something just before its note leaves the editor: its tab closes, shows another file or goes to Reading view, or a canvas card stops being edited (`beforeNoteLeaves`; the card's part is not public), whether another tab has the note with other text, running a cleanup when Obsidian unloads a rendered section (`cleanupWith`), drawing open Reading views again (`rerenderReadingViews`), and waiting for the plugin's stylesheet (`whenStyled`).

- Not here: features. Callers decide what to do when a lookup returns nothing.
- Every other file reaches these Obsidian internals only through here; a new one gets added here, guarded.
- Depends on: `core/` (reading a link target, going ahead of a method), `obsidian`, `@codemirror/` (types only).
- Used by: `livePreview/`, `main.ts`, `noteOff.ts`, `ui/`.
