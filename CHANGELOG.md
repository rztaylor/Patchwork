# Changelog

All notable changes are recorded here. Format follows Keep a Changelog.

## [Unreleased]

### Added
- Justified auto-galleries, 49 collage templates, lightbox, visual editor, and per-collage gap, corner and height overrides.
- README, repository workflow, CI, and release automation.
- Insert gallery command: pick or upload pictures in the editor dialog, then insert them as plain image embeds. A new draft can be switched between gallery and collage.
- The editor dialog has a Height slider for a collage, and a Fit to pictures button that gives a layout picked by hand the shape that crops its pictures least, as Auto does. Height then adjusts from the fitted shape; the editor shows when a layout is fitted, and "Use layout's shape" returns it to its designed shape.
- A Shape menu in the editor for gallery images: keep the picture's own shape, or crop it to square, 4:3, 3:2, 16:9, 3:4 or 2:3. A gallery image with a shape can be positioned.
- In the editor, a gallery picture or tray image dragged into a gallery lands between pictures, with a bar showing where before you let go. A tray image is inserted there instead of replacing a picture. Collages still swap and replace, and the cell a drop will land on is now outlined (the outline was hidden behind the picture).
- Collage layouts with a panorama (2e, 3f, 4e, 4f, 5g, 7g), band layouts of two, a row of smaller pictures, then two (7f, 8f, 9f), and portrait, landscape, portrait (3g). The README shows every layout.
- Lightbox caption settings: font, size, text colour, and an optional pill or full-width band background with its own colour and opacity, with a live preview in the settings.
- Keyboard access: in Reading view, Tab reaches each gallery and collage picture and Enter opens it in the lightbox. Two commands act on the block at the cursor: "Edit the gallery or collage at the cursor" and "Show the gallery or collage at the cursor in the image viewer". The editor's image tray moves with the arrow keys as one Tab stop.
- "Show the settings of the gallery or collage at the cursor" opens a block's settings popover from the keyboard. In the popover, Tab stays inside, every control shows focus, focus stays put after a reset, and Escape returns to the note where you were.
- Printing and Export to PDF never cut a picture at a page edge. A gallery or collage continues on the next page only between rows (a collage only where no picture spans the line), the heading or line introducing it stays with it, gallery rows fit the page width, and the toolbar does not print.
- Text beside a picture: add `pw:float=left` or `pw:float=right` to a single picture and the text after it wraps beside it in Reading view and in print. A number after a comma sets its width, `pw:float=right,30` (20% to 60% of the column; default 40%, set in Settings). Live Preview shows the picture at its width and side. Where too little text would fit beside it, as on a phone, the picture shows as an ordinary picture. A floated picture is never part of a gallery.
- Left, None and Right buttons on a single picture in Live Preview, in Obsidian's own hover bar on the picture, write or remove `pw:float` in one undo step; three commands do the same for the picture at the cursor, and a setting hides the buttons. A floated picture in Live Preview shows a dashed hint where its text will wrap in Reading view and print, and no resize corner (a dragged pixel width is ignored on a floated picture).
- Centre a single picture with `pw:center`, or the new Centre button beside Left and Right (now Left, Centre, Right, None) and the command "Centre the picture at the cursor". The picture keeps its size and is centred in Reading view, Live Preview and print; None, and the renamed command "Stop floating or centring the picture at the cursor", remove it.
- Frames for gallery and collage pictures, so pictures with similar edges no longer seem to run into each other: None, Hairline or Thick, in Auto (follows the theme), White, Black, Grey or Accent, each tuned for light and dark themes. Set them for galleries and collages in Settings or the toolbar popover; a single collage can choose its own (`pw:frame=thick pw:frame-color=white`). Frames take no space, so layouts do not move.
- A note can give its galleries their own gap, corner radius, frame and frame colour, saved as properties in the note (`patchwork-gap`, `patchwork-radius`, `patchwork-frame`, `patchwork-frame-color`). A gallery's settings popover now sets and resets these for its note, as a collage's does for that collage.
- Captions in the note: galleries can show captions underneath or overlaid on their pictures, and collages overlaid, as well as in the lightbox. Set the defaults in Settings; a note can choose its galleries' captions (`patchwork-captions`) and a collage its own (`pw:captions=overlay`), from the gear popover or the editor. Overlaid captions use the lightbox caption's look at their own size and stop at two lines; captions underneath keep each row lined up. Small collage cells show none.
- Limit the height of single pictures: an optional setting shows a single picture with no size of its own no taller than a maximum height (500 pixels by default), keeping its shape, so a portrait no longer fills the screen. Nothing is written to the note; a size you give a picture always wins, and galleries, collages and floated pictures are not affected.
- Row height for galleries: choose the height gallery rows aim for, 120 to 480 pixels (default 240), in Settings or for one note from a gallery's gear (`patchwork-row-height`). Rows still fill the width, and none is taller than 1.6 times the row height.
- Settings changed outside the plugin, for example by Obsidian Sync from another device, apply at once without restarting Obsidian. Invalid values are cleaned up as at startup.

### Changed
- The plugin's id is now `patchwork` (it was `pthwk`), so its folder is `.obsidian/plugins/patchwork/` and its listing reads plainly. Notes are unaffected. If you installed a test build by hand, move the folder and turn the plugin on again.
- The command "Turn Patchwork on or off in this note" is now "Turn on or off in this note", following Obsidian's guideline that a command's name leaves out the plugin's (the palette already shows "Patchwork:" in front). Hotkeys assigned to it keep working.
- Patchwork is desktop only for its first release. Phones and tablets follow in version 1.1, once it has been checked on real devices.
- The plugin's description now says what it does: "Galleries and collages that arrange themselves around your pictures, cropping as little as possible." The README opens the same way.
- The README shows what Patchwork looks like: fresh screenshots of a real note for every feature, mostly in dark mode with a few in light, the plain markdown beside the gallery and collage it makes, and the same note with Patchwork on and off. Install steps are at the top. The full reference (settings, commands, parameters, keyboard use, printing) is in a new user guide, `docs/user/Guide.md`, illustrated with screenshots of the editor, the toolbar, the alignment buttons, caption styles, the height limit and the settings.
- The settings popover on a gallery or collage is easier to scan: what its settings apply to ("this collage only", "every gallery in this note") is highlighted, a clear break separates the sliders from the frame and caption choices, "Reset to plugin defaults" is a labelled button under the settings it resets instead of an icon beside the note switch, and "Use Patchwork in this note" has its own footer with a line saying what turning it off does. A ✕ in its corner closes it; clicking outside and Escape still do.
- Settings, Patchwork is grouped by where each setting applies: Galleries, Collages, Single pictures, Lightbox, Captions and Captions over pictures. Where captions show is now with the gallery and collage settings, and the caption colours and background are under Captions over pictures, which says they apply in the lightbox and to overlaid captions. The lightbox caption size is hidden while the lightbox is off.
- Captions underneath gallery pictures are centred and use the caption font, like captions on pictures. They keep the theme's text colour.
- Galleries and collages now start with the same 8px gap and 8px corners (galleries were 6px and 4px, collages 4px and 6px), so a long collage no longer changes spacing after its ninth picture. Captions in notes start at 1 times the small interface text instead of 0.9. Settings you have already changed are kept.
- The settings popover on a gallery or collage changes only that note's galleries or that collage. The settings for every gallery and collage, including images per row, are changed in Settings, Patchwork, which the popover's Plugin settings link opens.
- Collage layouts 5a, 5b, 7a, 7c, 8c, 8e, 9c and 9e have row heights that give every cell the same shape, so pictures of one shape are not cropped. Notes that name them keep working.
- The lightbox caption sits on the bottom edge of the picture, as wide as the picture, instead of at the bottom of the screen, and hides while you zoom in.
- A collage's height now runs from 0.5 to 1.5, so the default 1 sits mid-slider. A taller value from an earlier version is shown as 1.5.
- The editor dialog shows whether you are editing a collage or a gallery, with an icon and a tinted badge in its header, and the convert button shows the icon of the type it converts to.
- Insert collage opens the editor dialog on a new collage, replacing its separate window. The note and vault are untouched until Insert, and the editor's image tray marks images already used.

### Fixed
- The lightbox no longer shows a picture's file name as its caption when the picture has none, also when opened with "Show the gallery or collage at the cursor in the image viewer".
- Pictures on consecutive lines that all stand alone, such as two `pw:solo` pictures, no longer get extra space between them in Live Preview; they look as in Reading view.
- With the cursor in a code block right under a table, Insert gallery and Insert collage put the new block after the code, not inside it.
- Insert collage no longer takes selected pictures out of a plain quote, or out of a callout whose first line is above the selection; they stay where they are.
- With two identical collages or galleries in a note, the editor dialog stays on the one you are editing. After a change, such as swapping two pictures, it used to move to the untouched copy, so the next change went there.
- Removing the first picture of a gallery in the editor no longer leaves a blank line above the gallery in the note.
- `patchwork: no` and `patchwork: off` now turn Patchwork off in Reading view, the commands and the block popover, as they already did in Live Preview, so all views agree. The property name may be in any case.
- A note whose first line is a `---` divider with no closing `---` has no properties, as in Obsidian: a `patchwork: false` or `patchwork-gap` line further down no longer changes the note in Live Preview.
- A collage whose pictures are not drawn in note order, such as two small pictures over one wide one (3e), no longer shuffles its pictures when it redraws (for example once they load), and the lightbox opens on the picture you clicked and steps in note order. Pictures past a collage's ninth step with the rest of the collage.
- In a note with Patchwork turned off (`patchwork: false`), collages show as ordinary callouts, with their box, icon and title and stacked pictures, in Live Preview and Reading view. Turning a note off or back on shows at once in both views, without reopening it.
- In Source mode, galleries show as their markdown lines, as the rest of the note does; switching between Source mode and Live Preview shows and hides them at once.
- In light mode, the slider handles in a block's settings popover and in the editor have a visible edge, instead of white on white.
- A collage's Edit and Settings buttons work straight after Patchwork is turned on or updated, without reopening the note.
- Changing the collage height or collage captions in Settings updates collages already shown in Live Preview, without reopening the note.
- The frame and caption choices in a block's settings popover no longer leave their name as a tooltip on screen after the popover closes.
- Consistent spacing around galleries, collages and stacked images.
- Development logging, debug files and debug commands are no longer part of the plugin.
- Inserting with the cursor inside a collage, table, image link, code block or frontmatter no longer breaks it.
- Insert collage no longer deletes selected text or unused images, and keeps their captions and settings.
- The editor closes when you leave its note, and no longer takes pastes meant for elsewhere.
- The stated minimum Obsidian version is now 1.6.6, which the plugin needs to add images.
- A caption that is only a number is no longer lost.
- Converting a collage that sits directly under text now gives a gallery.
- Focus changes made with the arrow keys are saved even if you press Done or close at once.
- A gallery image's `pw:crop` shape is now applied; it was read but ignored.
- The editor can be opened again after it fails to open once.
- Collage settings and the editor stay with their block when the note changes, including when it is changed outside the editor.
- Collage settings close when you leave the note.
- Live Preview galleries find images relative to their own note, not the active one.
- Images inside nested code blocks are no longer turned into galleries.
- Images whose file name contains brackets are recognised in markdown-style links.
- Typing above a gallery no longer rebuilds it, and closed editors are released.
- Images in the editor can be selected with the keyboard, and focus is kept when the editor redraws.
- Tab no longer gets stuck in Patchwork's settings tab, at a hidden reset arrow.
- Resting the mouse on a gallery or collage picture no longer shows an "Open … in the image viewer" tooltip.
- After closing the lightbox opened by a click in Live Preview, typing goes to the note again.
- Tab stays inside the editor and the lightbox, and focus no longer jumps away after adding a tray image. A selected image's actions are next in the Tab order, not behind the whole tray.
- Pictures, editor slots and the lightbox image are named by their caption or file name for screen readers, and the editor no longer shows its own name as a hover tooltip.
- The lightbox and collage spacing work in popout windows.
- Thumbnails in the image pickers no longer stay blank after they have loaded.
- Closing the lightbox no longer leaves an "Image viewer" or button tooltip on screen.
