# collage

Renders a collage callout as a template grid (a column of bands, so print can break between them) in Reading view and Live Preview, moving the existing image elements. It reads the callout, and draws from the one object `core/collageInputs.ts` makes of that and the settings, which is also the redraw key. `Collages` gives each callout one owner, which alone decides when it is drawn again and holds everything to release (observers, the gallery of extra pictures); `main.ts` only says which part of the page to bring up to date, and when to look there for collages without an owner. In Live Preview it marks the block Obsidian wraps a collage's callout in, not one around another callout that holds a collage, so the CSS can leave off that block's hover outline and edit button. In a note with `patchwork: false` it puts a drawn collage back as stacked pictures.

- Not here: template data and selection (`core/`, `templates/`), editing UI (`ui/`).
- Depends on: `core/`, `gallery/` (drawn pictures, and images past the ninth), `ui/` (the toolbar and the edit bridge only), `livePreview/` (only `livePreview/drawnPlace.ts`, where a collage is in the note, and `livePreview/selectedBlock.ts`, to show its lines), `dom.ts`.
- Used by: `main.ts`.
