# ui

User controls: commands, the toolbar and picture menu, the editor dialog and the Picture dialog, the settings popover and tab, dragging, and saving new images to the vault. Each file's header says what it owns.

- Not here: rules and text rewriting (`core/`), drawing blocks on the page (`gallery/`, `collage/`).
- Depends on: `core/`, `gallery/` (previews, drawn pictures), `lightbox/` (the view command), `livePreview/` (showing a gallery's lines), `main.ts` (the plugin's type only), `noteOff.ts`, `obsidian.ts`, `dom.ts`, `obsidian`, `@codemirror/`.
- Used by: `main.ts`, `collage/`, `livePreview/`.
- What draws on the page imports only its controls and the drag gesture. It asks for a dialog or the popover through `editBridge.ts`.
- Both dialogs open through `dialogs.ts`, one at a time. The editor dialog's parts reach it only through `panelContext.ts`, and it reaches the note only through its source (`panelSource.ts`).
- The picture menu, commands and dialogs act on a picture or block only where `mayActIn` (`noteOff.ts`) allows.
- An edit to a note's text is one editor transaction, built by `core/`.
