# ui

User controls: the commands (`commands.ts`, most acting on the picture, gallery or collage at the cursor), toolbar, the Patchwork button and the hint on a picture that can float or be centred (`floatControls.ts`), the picture menu (`pictureMenu.ts`, on right-click and from that button), Patchwork's own icons (`icons.ts`), editor dialog (editing blocks and making new ones: `editPanel.ts`, with its parts in their own files: the shared `panelContext.ts`, the previews in `schematic.ts`, the image tray in `imageTray.ts`, the Position view in `positionView.ts`, the layout column in `layoutControls.ts` and the selected image's actions in `imageActions.ts`), the Picture dialog for one single picture (`pictureDialog.ts`, with the embed it follows in `pictureSource.ts` and its settings column in `picturePanel.ts`), drag handling, settings popover and tab with their shared controls (a slider in `settingSlider.ts`, choice buttons and colour swatches in `choiceField.ts`, the label line both use in `fieldHeader.ts`), keeping Tab inside a dialog (`focusTrap.ts`), and saving new images to the vault.

- Not here: text rewriting rules (`core/edit.ts`); the page rendering of blocks (`gallery/`, `collage/`).
- Note edits are single editor transactions built from `core/` helpers.
- The settings popover saves through a target (`popoverTarget.ts`): one collage's header overrides, or a note's own gallery properties. Each target lists its fields once; the popover draws and saves them all the same way.
- The dialog's parts reach the dialog only through `PanelContext`; none keeps state of its own between redraws except what the dialog hands it (the tray's filter and search).
- The dialog reads and rewrites block text only through `PanelSource`: `panelSource.ts` (a block in the note) or `draftSource.ts` (a new collage or gallery, which writes nothing until Insert).
- Depends on: `core/`, `gallery/` (previews), `lightbox/` (the view-at-cursor command), `obsidian.ts` (Obsidian lookups), and the plugin type from `main.ts`.
- Renderers reach the UI through `editBridge` and `toolbar` only.
