# Architecture

- Language: TypeScript, bundled by esbuild (`esbuild.config.mjs`) to `main.js` (gitignored build output). Obsidian and CodeMirror packages are external.
- Layout:
  - `src/core/`: pure logic: reading a note (embeds, headers, blocks), rewriting it (edits, regrouping, dragging), layout (rows, templates, focus, zoom) and settings. No DOM or Obsidian imports. Unit tested. Its `BOUNDARY.md` lists every file.
  - `src/gallery/`: auto-gallery layout and Reading view post-processing.
  - `src/collage/`: collage rendering (CSS Grid from templates).
  - `src/float/`: floated and centred pictures in Reading view, and their shared styling.
  - `src/livePreview/`: Live Preview (CodeMirror) integration.
  - `src/lightbox/`: lightbox.
  - `src/ui/`: commands, toolbar, picture menu, the editor dialog (galleries and collages, in the note or new) and the Picture dialog (both built on one dialog shell), settings popover and tab, dragging and attachments.
  - `src/templates/default.json`: the 49 built-in collage templates. Released names are never renamed or reused.
  - `src/main.ts`: plugin entry.
  - `src/noteOff.ts`: turning Patchwork off for one note (`patchwork: false`), the one check for whether Patchwork may act in a note (`mayActIn`), and redrawing its Reading views when that changes.
  - `src/obsidian.ts`: the one place for Obsidian lookups beyond its public API (guarded) and shared ones (image link, note view for an editor).
- Dependency direction: `core` imports nothing from the other folders. Per-unit rules are in the boundary documents.
- Edits to notes go through pure helpers in `src/core/`, applied as one editor transaction (one undo step): `edit.ts` (pictures within a block), `embedEdit.ts` (one picture's embed, through `embedSegments.ts`), `layoutEdit.ts` (a collage header), `convert.ts` (convert and split blocks), `regroup.ts` (split, join and move actions), `drop.ts` (dragging; where the pointer aims during a drag is `dropAim.ts`), with shared line helpers in `noteLines.ts` and `textChange.ts` for the editor change.
- Boundary documents: required and committed, one per unit: `BOUNDARY.md` in each `src/` subfolder, `src/main.boundary.md` for the entry point, `src/obsidian.boundary.md` for the Obsidian adapter and `src/noteOff.boundary.md` for the note switch. Exempt: `scripts/`, `test/`. Update them in the same change that moves a responsibility.
- Generated assets: `main.js`, `docs/dev/specs/template-contact-sheet.html` and `docs/media/layouts-*.svg` (both from `scripts/contact-sheet.mjs`).
- Storage: plugin settings in Obsidian's `data.json`; per-collage overrides in the callout header.
