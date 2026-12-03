# main

Plugin entry (`main.ts`): loads settings and templates, registers views, commands, events and handlers, and cleans up on unload. `debug.ts` is its development logging sink.

- Not here: layout, rendering, editing or lightbox behaviour; those belong to their folders.
- Depends on: every unit. Only `ui/` refers back, for the plugin type.
