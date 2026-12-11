# obsidian

Adapter for Obsidian lookups beyond its plain public API (`obsidian.ts`): the CodeMirror view inside an editor, the Strict line breaks option, opening this plugin's settings tab (all three not public, each guarded to fail quietly), the vault file an image link points at, the note view that holds an editor, running a cleanup when Obsidian unloads a rendered section (`cleanupWith`), and drawing open Reading views again (`rerenderReadingViews`).

- Not here: features. Callers decide what to do when a lookup returns nothing.
- Every other file reaches these Obsidian internals only through here; a new one gets added here, guarded.
- Depends on: `obsidian` and CodeMirror types only. Used by `main.ts`, `ui/` and `livePreview/`.
