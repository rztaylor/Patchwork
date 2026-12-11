# noteOff

Turning Patchwork off for one note (`noteOff.ts`): reading and writing `patchwork: false` in a note's properties, keeping track of which notes are off, and rendering a note's open Reading views again when it is turned off or on.

- Not here: Live Preview's side, which marks the editor and redraws its collages (`livePreview/noteSwitch.ts`); the Reading view post-processors that skip an off note (`main.ts` registers them with `isOffNote`).
- Depends on: `obsidian`, `obsidian.ts` (redrawing Reading views) and `core/noteSettings.ts` (the `patchwork: false` property). Used by `main.ts`.
