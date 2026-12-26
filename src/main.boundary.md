# main

Plugin entry (`main.ts`): loads settings and templates, and wires features up: the settings tab, editor extensions, Reading view post-processors, the lightbox's page events, the settings popover and editor dialog handlers, and the commands (`ui/commands.ts`). It passes on two events to Live Preview's galleries: a settings change to every editor, and Obsidian matching links to files anew to the editors with a gallery waiting for a picture's file. It puts the page-wide style variables and classes from `core/pageStyle.ts` on every window's body, and removes exactly those on unload.

- Not here: layout, rendering, editing, command bodies, note on/off tracking (`noteOff.ts`) or lightbox behaviour; those belong to their units.
- Depends on: every unit. Only `ui/` refers back, for the plugin type.
