# ui

User controls: commands, the toolbar and picture menu, the editor dialog and the Picture dialog, the settings popover and tab, dragging, and saving new images to the vault.

- Not here: text rewriting rules (`core/`); the page rendering of blocks (`gallery/`, `collage/`).
- Depends on: `core/`, `gallery/` (previews and drawn-picture selectors), `lightbox/` (the view-at-cursor command), `livePreview/gallery.ts` (showing a gallery's lines), `obsidian.ts` (Obsidian lookups), `dom.ts` (the window a dialog is in), `noteOff.ts` (whether Patchwork may act in a note), and the plugin type from `main.ts`.
- Renderers reach the UI through `editBridge.ts` and `toolbar.ts` only.
- Note edits are single editor transactions built from `core/` helpers.

Entry points:
- `commands.ts`: the plugin's commands, most acting on the picture, gallery or collage at the cursor.
- `editBridge.ts`: where renderers ask for the editor dialog, the Picture dialog, the settings popover or a collage drop without importing them. `toolbar.ts`: the Edit, Source and Settings toolbar on each block, and finding its Settings button (`settingsButton`).
- `floatControls.ts`: the Patchwork button and hint on a picture that can float or be centred. `pictureMenu.ts`: the picture menu, on right-click and from that button.
- `pictureActions.ts`: the one place a picture action's menu title, command name, icon and Picture dialog button are written. Not which actions apply (`core/`), nor their order.
- The menu, the commands at the cursor and the dialogs act only where `mayActIn` (`noteOff.ts`) allows.
- `icons.ts`: Patchwork's own icons. `typeIcons.ts`: the collage and gallery icons in the dialog.

Dialogs:
- `dialogs.ts`: only one of the two dialogs is open at a time; the bridge and the commands open either through it. It closes the open one first and keeps track of the place asked for, as closing may write to the note.
- `dialogShell.ts`: the frame both are built in: overlay, name, title row, file pickers, and the keys they share (Tab, Escape, Undo and Redo). It holds the dialog's one waiting save (`pending`, from `core/pendingSave.ts`): a focus point moved by the arrow keys or mid-drag, or in the editor dialog a caption being typed. The shell writes it before Undo and Redo and drops it on close; each dialog writes it before its other changes and before closing, except that Reset to centre drops it, since it replaces the move.
- `focusTrap.ts`: keeping Tab inside a dialog, and keeping focus across a redraw (both dialogs and the settings popover), by the names in `core/focusKey.ts`.
- `captionField.ts`: a picture's caption field, in both dialogs; in the editor dialog what is typed waits in the pending save.
- `pressWatch.ts`: whether a button, finger or pen is down in the editor dialog.
- `editPanel.ts`: the editor dialog for a gallery or collage, or a new one. Its parts reach it only through `PanelContext` (`panelContext.ts`), and keep no state between redraws except what it hands them (the tray's filter, search, list and place in it). It decides when a redraw nobody asked for may run (not during a press or while a caption is typed), switches its controls off while images are saved, and follows the drawn pictures through outside changes: the parts name a picture by the number it was drawn with, and `editPicture` finds where it is now. What it is doing is one value, changed only through `core/dialogState.ts`; pointed at another block, it is closed and opened afresh:
  - `schematic.ts`: the previews.
  - `imageTray.ts`: the image tray.
  - `positionView.ts`: the Position view.
  - `layoutControls.ts`: the layout column, with its template thumbnails from `templatePicker.ts`.
  - `imageActions.ts`: the selected image's actions.
  - `blockKinds.ts`: what the dialog shows per block kind, and its title for what a draft goes in as.
- The editor dialog reads and rewrites the note only through the source it is opened on (`EditorSource`, `panelSource.ts`), whose `kind` says which it is. Both extend `PanelSource`, which is all the dialog's parts see:
  - a block in the note (`NotePanelSource`; `NoteSource` is the one there is), which also gives the whole note and the block's lines, for Convert, Split and Move out: `core/` works those out from the lines around the block too, as it does for the commands and the picture menu;
  - a draft (`DraftPanelSource`): a new collage, gallery or single image (`draftSource.ts`, which writes nothing until Insert), or a collage with a dropped picture added (`collageDropSource.ts`, which moves the picture in only on Add to collage). Both extend `DraftBase` (`draftBase.ts`: the draft's undo history), which holds images from the device in memory (`pendingImages.ts`).
- `pictureDialog.ts`: the Picture dialog for one single picture, with the embed it follows in `pictureSource.ts` and its settings column in `picturePanel.ts`.
- `attachments.ts`: saving new images into the vault, and deleting them again when a write is abandoned, unless the user has renamed, moved or linked to them since.

Settings:
- `settingsPopover.ts`: the settings popover, saving through a target (`popoverTarget.ts`): one collage's header overrides (read and written by `blockOverrides.ts`), or a note's own gallery properties. Each target lists its fields once; the popover draws and saves them all the same way.
- `settingsTab.ts`: the settings tab.
- Shared controls: a slider (`settingSlider.ts`), choice buttons and colour swatches (`choiceField.ts`), and the label line both use (`fieldHeader.ts`).

Dragging:
- `dragGesture.ts`: the gesture both drags share: press, start distance, preview, Escape, cleanup, and cancelling every drag on unload.
- `dragSwap.ts`: the editor dialog's drag, onto a collage slot or between gallery slots, and which slot a point is on or beside (`dropTargetAt`, also asked for a dropped file).
