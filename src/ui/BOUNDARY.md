# ui

User controls: commands, toolbar, picture menu, the editor dialog and the Picture dialog, settings popover and tab, dragging, and saving new images to the vault. Each file's header says what it owns.

- Not here: rules and text rewriting (`core/`), drawing blocks on the page (`gallery/`, `collage/`).
- Depends on: `core/`, `gallery/` (previews, drawn pictures), `lightbox/` (the view command), `livePreview/` (`livePreview/selectedBlock.ts` to show a block's lines, `livePreview/docLines.ts` to read the open note, `livePreview/drawnPlace.ts` for what a drawn element stands for there), `main.ts` (the plugin's type only), `noteOff.ts`, `properties.ts`, `obsidian.ts`, `dom.ts`, `obsidian`, `@codemirror/`.
- Used by: `main.ts`, `collage/`, `livePreview/`.
- `collage/` and `livePreview/` import only the controls they show on the page, the drag gesture and `editBridge.ts`, which they ask for a dialog or the popover.
- Both dialogs open through `dialogs.ts`, one at a time. The editor dialog's parts do not import it: it hands them a `PanelContext` and callbacks.
- The picture menu, the commands at the cursor, and opening a dialog on a picture or block first ask `mayActIn` (`noteOff.ts`). Starting a new block does not, on purpose.
- A change to a note's text is worked out by `core/` and written as one editor change; a note's properties are written through `properties.ts`.
