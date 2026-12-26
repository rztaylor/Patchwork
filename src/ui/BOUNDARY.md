# ui

User controls: commands, the toolbar and picture menu, the editor dialog and the Picture dialog, the settings popover and tab, dragging, and saving new images to the vault.

- Not here: text rewriting rules (`core/`); the page rendering of blocks (`gallery/`, `collage/`).
- Depends on: `core/`, `gallery/` (previews and drawn-picture selectors), `lightbox/` (the view-at-cursor command), `livePreview/gallery.ts` (showing a gallery's lines), `obsidian.ts` (Obsidian lookups), `noteOff.ts` (whether Patchwork may act in a note), and the plugin type from `main.ts`.
- Renderers reach the UI through `editBridge.ts` and `toolbar.ts` only.
- Note edits are single editor transactions built from `core/` helpers.

Entry points:
- `commands.ts`: the plugin's commands, most acting on the picture, gallery or collage at the cursor.
- `editBridge.ts`: where renderers ask for the editor dialog, the Picture dialog, the settings popover or a collage drop without importing them. `toolbar.ts`: the Edit, Source and Settings toolbar on each block.
- `floatControls.ts`: the Patchwork button and hint on a picture that can float or be centred. `pictureMenu.ts`: the picture menu, on right-click and from that button.
- `pictureActions.ts`: what each action on a picture is called: its menu item, its command and its choice in the Picture dialog. The menu, the commands and the Picture dialog take their wording and icons from it and from nowhere else. It does not decide which actions apply (`core/`) or the order each place shows them in.
- A menu item, a command at the cursor or a dialog acts only where `mayActIn` (`noteOff.ts`) says Patchwork may. Inserting a new block and the note's own on/off switch are not held back by it.
- `icons.ts`: Patchwork's own icons. `typeIcons.ts`: the collage and gallery icons in the dialog.

Dialogs:
- `dialogs.ts`: only one of the two dialogs is open at a time; the bridge and the commands open either through it.
- `dialogShell.ts`: the frame both are built in: overlay, name, title row, file pickers, and the keys they share (Tab, Escape, Undo and Redo).
- `focusTrap.ts`: keeping Tab inside a dialog, and keeping focus across a redraw (both dialogs and the settings popover).
- `captionField.ts`: a picture's caption field, in both dialogs.
- `editPanel.ts`: the editor dialog for a gallery or collage, or a new one. Its parts reach it only through `PanelContext` (`panelContext.ts`), and keep no state between redraws except what it hands them (the tray's filter, search and place in the list):
  - `schematic.ts`: the previews.
  - `imageTray.ts`: the image tray.
  - `positionView.ts`: the Position view, which also gets the dialog's save-on-leave hook (`setFlush`).
  - `layoutControls.ts`: the layout column, with its template thumbnails from `templatePicker.ts`.
  - `imageActions.ts`: the selected image's actions.
  - `blockKinds.ts`: what the dialog shows per block kind, and its title for what a draft goes in as.
- The editor dialog reads and rewrites block text only through `PanelSource` (`panelSource.ts`), whose `kind` says which it is:
  - a block in the note (`NoteSource`, `panelSource.ts`);
  - a draft (`DraftPanelSource`): a new collage, gallery or single image (`draftSource.ts`, which writes nothing until Insert), or a collage with a dropped picture added (`collageDropSource.ts`, which moves the picture in only on Add to collage). Both extend `DraftBase` (`draftBase.ts`: the draft's undo history), which holds images from the device in memory (`pendingImages.ts`).
- `pictureDialog.ts`: the Picture dialog for one single picture, with the embed it follows in `pictureSource.ts` and its settings column in `picturePanel.ts`.
- `attachments.ts`: saving new images into the vault, and deleting them again when a write is abandoned.

Settings:
- `settingsPopover.ts`: the settings popover, saving through a target (`popoverTarget.ts`): one collage's header overrides (read and written by `blockOverrides.ts`), or a note's own gallery properties. Each target lists its fields once; the popover draws and saves them all the same way.
- `settingsTab.ts`: the settings tab.
- Shared controls: a slider (`settingSlider.ts`), choice buttons and colour swatches (`choiceField.ts`), and the label line both use (`fieldHeader.ts`).

Dragging:
- `dragGesture.ts`: the gesture both drags share: press, start distance, preview, Escape, cleanup, and cancelling every drag on unload.
- `dragSwap.ts`: the editor dialog's drag, onto a collage slot or between gallery slots.
