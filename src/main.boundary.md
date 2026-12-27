# main

Plugin entry (`main.ts`): loads settings and templates, and wires features up: the settings tab, editor extensions, Reading view post-processors, the lightbox's page events, the settings popover and editor dialog handlers, and the commands (`ui/commands.ts`). It tells Live Preview's galleries when to read their note again: on a settings change, and when the vault's files changed (links matched to files anew, or a picture file replaced). It tells `collage/` which part of the page to bring up to date (every window on a settings change, one editor when it opens or its note is turned off or on), and to release its collages on unload. It puts the page-wide style variables and classes from `core/pageStyle.ts` on every window's body, and removes exactly those on unload.

- Not here: layout, rendering, editing, command bodies, note on/off tracking (`noteOff.ts`) or lightbox behaviour; those belong to their units.
- Depends on: every unit (`collage/`, `core/`, `float/`, `gallery/`, `lightbox/`, `livePreview/`, `templates/`, `ui/`, `dom.ts`, `noteOff.ts`, `obsidian.ts`), `obsidian`, `@codemirror/`.
- Used by: `ui/` (the plugin's type only).
