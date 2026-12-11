# Architecture

- Language: TypeScript, bundled by esbuild (`esbuild.config.mjs`) to `main.js` (gitignored build output). Obsidian and CodeMirror packages are external.
- Layout:
  - `src/core/`: pure logic (params, rows, collage selection, templates, focus, edit helpers, settings). No DOM or Obsidian imports. Unit tested.
  - `src/gallery/`: auto-gallery layout and Reading view post-processing.
  - `src/collage/`: collage rendering (CSS Grid from templates).
  - `src/float/`: floated and centred pictures in Reading view, and their shared styling.
  - `src/livePreview/`: Live Preview (CodeMirror) integration.
  - `src/lightbox/`: lightbox.
  - `src/ui/`: commands, toolbar, editor dialog (split into the dialog, its previews, image tray, Position view, layout column and image actions), settings popover and tab, insert dialog, drag and attachments.
  - `src/templates/default.json`: the 49 built-in collage templates. Released names are never renamed or reused.
  - `src/main.ts`: plugin entry.
  - `src/noteOff.ts`: turning Patchwork off for one note (`patchwork: false`) and redrawing its Reading views when that changes.
  - `src/obsidian.ts`: the one place for Obsidian lookups beyond its public API (guarded) and shared ones (image link, note view for an editor).
- Dependency direction: `core` imports nothing from the other folders. Per-unit rules are in the boundary documents.
- Edits to notes go through pure helpers in `src/core/`, applied as one editor transaction (one undo step): `edit.ts` (pictures within a block), `embedEdit.ts` (one picture's embed, through `embedSegments.ts`), `layoutEdit.ts` (a collage header), `convert.ts` (convert and split blocks), `regroup.ts` (split, join and move actions), `drop.ts` (dragging), with shared line helpers in `noteLines.ts` and `textChange.ts` for the editor change.
- Boundary documents: required and committed, one per unit: `BOUNDARY.md` in each `src/` subfolder, `src/main.boundary.md` for the entry point, `src/obsidian.boundary.md` for the Obsidian adapter and `src/noteOff.boundary.md` for the note switch. Exempt: `scripts/`, `test/. Update them in the same change that moves a responsibility.
- Generated assets: `main.js`, `docs/dev/specs/template-contact-sheet.html` and `docs/media/layouts-*.svg` (both from `scripts/contact-sheet.mjs`).
- Storage: plugin settings in Obsidian's `data.json`; per-collage overrides in the callout header.
