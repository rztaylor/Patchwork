# Architecture

- Language: TypeScript, bundled by esbuild (`esbuild.config.mjs`) to `main.js` (gitignored build output). Obsidian and CodeMirror packages are external.
- Layout:
  - `src/core/`: pure logic (params, rows, collage selection, templates, focus, edit helpers, settings). No DOM or Obsidian imports. Unit tested.
  - `src/gallery/`: auto-gallery layout and Reading view post-processing.
  - `src/collage/`: collage rendering (CSS Grid from templates).
  - `src/livePreview/`: Live Preview (CodeMirror) integration.
  - `src/lightbox/`: lightbox.
  - `src/ui/`: toolbar, editor dialog, settings popover and tab, insert dialog, drag and attachments.
  - `src/templates/default.json`: the 49 built-in collage templates. Released names are never renamed or reused.
  - `src/main.ts`: plugin entry.
  - `src/obsidian.ts`: the one place for Obsidian lookups beyond its public API (guarded) and shared ones (image link, note view for an editor).
- Dependency direction: `core` imports nothing from the other folders. Per-unit rules are in the boundary documents.
- Edits to notes go through pure helpers in `src/core/edit.ts`, applied as one editor transaction (one undo step).
- Boundary documents: required and committed, one per unit: `BOUNDARY.md` in each `src/` subfolder, `src/main.boundary.md` for the entry point and `src/obsidian.boundary.md` for the Obsidian adapter. Exempt: `scripts/`, `test/. Update them in the same change that moves a responsibility.
- Generated assets: `main.js`, `docs/dev/specs/template-contact-sheet.html` and `docs/media/layouts-*.svg` (both from `scripts/contact-sheet.mjs`).
- Storage: plugin settings in Obsidian's `data.json`; per-collage overrides in the callout header.
