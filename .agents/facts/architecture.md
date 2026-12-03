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
- Dependency direction: `core` imports nothing from the other folders. Per-unit rules are in the boundary documents.
- Edits to notes go through pure helpers in `src/core/edit.ts`, applied as one editor transaction (one undo step).
- Boundary documents: required and committed, one per unit: `BOUNDARY.md` in each `src/` subfolder, and `src/main.boundary.md` for the entry point (with `debug.ts`). Exempt: `scripts/`, `test/`, `build.d.ts`. Update them in the same change that moves a responsibility.
- Generated assets: `main.js`, `docs/dev/specs/template-contact-sheet.html` (from `scripts/contact-sheet.mjs`).
- Storage: plugin settings in Obsidian's `data.json`; per-collage overrides in the callout header.
