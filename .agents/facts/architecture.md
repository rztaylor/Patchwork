# Architecture

- Language: TypeScript, bundled by esbuild (`esbuild.config.mjs`) to `main.js` (gitignored build output). Obsidian and CodeMirror packages are external.
- Layout:
  - `src/core/`: pure logic (params, rows, collage selection, templates, focus, edit helpers, settings). No DOM or Obsidian imports. Unit tested.
  - `src/gallery/`: auto-gallery layout and Reading view post-processing.
  - `src/collage/`: collage rendering (CSS Grid from templates).
  - `src/livePreview/`: Live Preview (CodeMirror) integration.
  - `src/lightbox/`: lightbox.
  - `src/ui/`: toolbar, editor dialog, settings popover and tab, insert dialog, drag and attachments.
  - `src/templates/default.json`: the 39 built-in collage templates.
  - `src/main.ts`: plugin entry. `src/debug.ts`: development logging.
  - `src/spike/`: empty leftover; remove.
- Dependency direction: `core` imports nothing from the other folders; UI and integration code import `core`.
- Edits to notes go through pure helpers in `src/core/edit.ts`, applied as one editor transaction (one undo step).
- Boundary documents: not used. Decision needed: whether to adopt them.
- Generated assets: `main.js`, `docs/template-contact-sheet.html` (from `scripts/contact-sheet.mjs`).
- Storage: plugin settings in Obsidian's `data.json`; per-collage overrides in the callout header.
