# collage

Renders a collage callout as a template grid (a column of bands, so print can break between them) in Reading view and Live Preview, moving the existing image elements. A collage is drawn from one object (`CollageInputs` in `render.ts`: header, own settings, layout, pictures, and the gallery settings when pictures past the ninth are shown as a gallery), which is also its redraw key, so it is drawn again exactly when one of those changes. In Live Preview it marks the block Obsidian wraps the callout in, so the CSS can leave off that block's hover outline and edit button. In a note with `patchwork: false` it puts a drawn collage back as stacked pictures.

- Not here: template data and selection (`core/`, `templates/`), editing UI (`ui/`).
- Depends on: `core/`, `gallery/` (images past the ninth), and `ui/` only for the toolbar and `editBridge`.
