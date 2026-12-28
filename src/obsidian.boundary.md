# obsidian

Adapter for Obsidian lookups beyond its plain public API (`obsidian.ts`): the CodeMirror view inside an editor, which line an editor draws from (`drawFrom`), the Strict line breaks option, opening this plugin's settings tab, placing a menu section above the destructive one (all five not public, each guarded to fail quietly), the vault file an image link points at, whether Obsidian inverts a picture in dark mode (the `#invert` flag, from Obsidian 1.16, with the class that marks one Patchwork draws itself), the note view that holds an editor, running a cleanup when Obsidian unloads a rendered section (`cleanupWith`), and drawing open Reading views again (`rerenderReadingViews`).

- Not here: features. Callers decide what to do when a lookup returns nothing.
- Every other file reaches these Obsidian internals only through here; a new one gets added here, guarded.
- Depends on: `obsidian` and CodeMirror types, and `core/params.ts` for reading a link target. Used by `main.ts`, `ui/` and `livePreview/`.
