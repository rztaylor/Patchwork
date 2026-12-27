# core

Pure logic: everything that reads or rewrites a note's text, lays pictures out or decides a rule, with no DOM, Obsidian or CodeMirror calls and no file access. Tested in `test/`.

- Not here: DOM, Obsidian or CodeMirror calls, file access.
- Depends on: nothing outside `core/`.

Reading a note:
- `frontmatter.ts`: where a note's frontmatter ends; the one place that decides it.
- `header.ts`: the collage header line (`> [!collage-…|…]`), the only place that recognises or takes it apart; quote markers, a quote block's extent and a collage's body lines (`collageBody`).
- `noteStructure.ts`: what kind of line each line of a note is (`lineKinds`; `writingKinds` for writing to the note): properties, code, blank, list or quote, heading, rule or table row, paragraph text, the one place that decides it; which kinds are code or properties (`isCode`), where a list item ends (`itemEnd`), and following a code fence in a piece of a note (`fenceTracker`). Not here: what an embed, a collage or a gallery is.
- `noteIndex.ts`: a note read once (`NoteIndex`): its lines with their kinds (`editorKinds` for what the editor shows, `writingKinds` for writing a new block), its blocks (`chunks`), its galleries and which one a line is in, and which collage a line is in (`collageAt`, the one place that finds a collage's extent). Whatever asks about lines in a note takes a `Note` (lines, or an index already made) and asks the index; only the index classifies a note. An index holds its own copy of the lines and never changes: a changed note gets a new one. Not here: what may be done with a picture or block.
- `embed.ts`: a picture's link, the one place that recognises it in a note, alone, on a line of pictures or anywhere in a text (`matchEmbedAt`, `parseImageLine`, `findEmbedSpans`), and takes it apart into its segments and puts it back (`segmentsOf`, `mapSegments`); what its target says: whether it is a picture (`isImageTarget`), the file it names without its `#…` ending (`targetFile`), Obsidian's `#invert` flag (`hasInvertFlag`), and the one rule for cutting a link's ending off, with why it differs by use (`cutEnding`). Not here: what a segment means, or changing one.
- `embedSegments.ts`: what one `|`-separated segment of an embed says, for reading and rewriting a picture's settings alike; the float width range.
- `params.ts`: a picture's settings (`EmbedParams`), read from its segments or a drawn picture's alt text, and whether they keep it out of a gallery (`standsAlone`).
- `galleryRuns.ts`: which pictures form an auto-gallery: the runs in the lines `noteStructure.ts` calls paragraph text (`findImageRuns`), and the same for a paragraph Reading view has drawn (`planParagraph`, `sharesLine`).
- `block.ts`: block kinds (`BlockKind`), the block a line is in, as the views need it, what a block's text says, how the editor dialog and the settings popover follow an open block through changes, and when the cursor shows a block's source.
- `drawnPictures.ts`: which of the block's pictures each one the editor dialog drew is now, and one held on to across redraws or while a file is saved.
- `followPictures.ts`: where each picture of an open block is after the note changed from outside the dialog, or that it cannot be told for certain; and what stays selected after the dialog's own Undo.
- `dialogState.ts`: what the editor dialog is doing (its view and the picture it is on, whether it is saving, asking or closed, and whether a redraw is due), and the one function that takes it from one state to the next.
- `noteSettings.ts`: a note's own gallery settings from its properties, the edit the gallery popover makes to them, and whether the note turns Patchwork off (one rule for both views).
- `overrides.ts`: a collage's own settings in its header.
- `selection.ts`: what Insert collage may take from a selection, given what its lines are in the note, and where a new block may go without cutting something in two.

Rewriting a note (each change is plain markdown, applied by the UI as one editor change):
- `edit.ts`: a block's pictures: swap, move, remove, replace, add.
- `embedEdit.ts`: one picture's embed: settings, alignment, float width, caption, the embed it takes into a collage (`embedForCollage`) or into a gallery by a drag (`embedForGallery`), Replace keeping its layout.
- `layoutEdit.ts`: a collage header's layout, kept shape and own settings.
- `convert.ts`: collage to gallery and back, as text or in the note (`convertBlock`), splitting a collage, and the blank lines around a rewritten block.
- `noteLines.ts`: where a picture is in the note's lines, and the line surgery regrouping, moving and dragging share.
- `regroup.ts`: the picture actions (split, join, move out, move up and down, Remove), for a picture by its line or, from the editor dialog, by its number in its block (`applyActionInBlock`), and which the picture menu offers.
- `drop.ts`: dragging a picture: where it may drop, between blocks, in a gallery gap or onto a single picture to make a gallery of the two (`dropTargets`, `dropPicture`), which single pictures can be dragged (`draggableLines`), and which collages it may be added to and the move that adds it (`collageDropTargets`, `moveIntoCollage`).
- `dropAim.ts`: what the pointer means during that drag, from the boxes measured on screen (`aimDrop`): a collage, a single picture's edge, a gallery gap or a line between blocks, with where its marker goes (`slotLines` and `slotY` for a line), whether the marker is in view, and how fast the note scrolls near its edges (`edgeScroll`).
- `textChange.ts`: the smallest change between two versions of a note, for one undo step, and telling Patchwork's own changes from typing.
- `collage.ts`: writing a new collage block. `collageInputs.ts`: everything a collage on the page is drawn from, as one object that is also its redraw key.
- `draft.ts`: a new block's draft, what it goes in as for the number of images in it, the text it writes (`draftBlock`), its undo history and the stand-ins for images not saved yet.
- `insertPlan.ts`: the pictures the editor dialog opens with from a selection (`draftSelection`), where it writes a new block and what it replaces.
- `arrange.ts`: the editor dialog's rearranging rules: where a dragged, tapped or Alt+Arrow-moved picture goes, which gaps the drop marker offers and where it is drawn, where a drop in a gap looks for its picture (`probePoints`), removing, where a new picture goes (dropped from the tray or as a file, clicked or pasted: `trayDrop`, `placeEmbeds`), and when an Auto collage's layout is locked.
- `float.ts`: which pictures can float or be centred and which do, the readable-line rule, the Live Preview wrap hint's width, whether galleries are drawn alongside floats, the alignment edits, and a single picture's caption in the note (`singleCaptionOf`).
- `picture.ts`: a single picture as the Picture dialog reads and changes it, and where its crop frame sits.

Layout and styling:
- `rows.ts`: justified row layout. `galleryPlan.ts`: one gallery's plan at a width (rows, cells, captions, height). `layoutLoop.ts`: when a gallery lays itself out (a frame after a size report, and again if it had no width then, or if it left the window it asked for the frame in).
- `templates.ts`: collage templates, validation, scoring and selection, a collage's geometry (`collageGeometry`, which the page and the editor preview both draw from), its bands for print, its height-adjusted shape and the layout a picked template means.
- `crop.ts`: a picture's forced shape: its ratio, how it is written, and the shapes the editor offers with their menu text.
- `focus.ts`: focal-point maths, the arrow-key steps of a focus point and its readout text (one rule for both dialogs), and the shared `clamp` and `Point`. `pendingSave.ts`: a save that waits a moment after the last key press, or until a drag or typing ends, and can be written early or dropped. `zoom.ts`: lightbox zoom, pinch, pan and swipe maths, and which pictures the lightbox steps through from a block.
- `caption.ts`: lightbox caption placement and styling variables. `frame.ts`: picture frame variables. `pageStyle.ts`: the one list of page-wide style variables and classes set on every window's body.
- `settings.ts`: settings, defaults, ranges and validation, with `clampToStep` and `pickChoice`, and the settings a gallery's rows are drawn from on their own (`GalleryRowSettings`, `galleryRowSettings`). `settingsCatalog.ts`: every option in the settings tab as data, with its text.
- Each family of setting has one table that its defaults, reading, writing and checking come from. Adding a setting needs its type, one row and, where it has a control, its text:
  - plugin setting: `PatchworkSettings`, a row in `SETTING_SPECS` (`settings.ts`), a row in `settingsCatalog.ts`;
  - a collage's own: `CollageOverrides`, a row in `SPECS` (`overrides.ts`), a sample value in `test/setting-tables.test.ts`, a field in the popover (`COLLAGE_FIELDS` in `ui/popoverTarget.ts`). The row's kind decides how the popover saves it (`isOverrideKey`);
  - a note's own: `NoteGalleryOverrides`, a row in `SPECS` (`noteSettings.ts`), a sample value in the same test, a field in the popover (`NOTE_FIELDS`).
  A popover field names the plugin setting it falls back to, so that one comes first (a choice's is also listed in `ChoiceSetting` there). A missing row in a table or sample value does not compile, a missing catalog row fails `test/settingsCatalog.test.ts`, and `test/setting-tables.test.ts` checks every row is kept, read and written. A missing popover field is not caught: the setting works when written by hand but has no control. Showing a collage slider's value while it is dragged is separate (`preview` in `ui/popoverTarget.ts`); without it the value shows once saved.
- `boundedCache.ts`: a cache with a size limit, for picture shapes and laid-out heights.
- `files.ts`: whether a file is an image, by its path (`isImagePath`; link text is `isImageTarget` in `embed.ts`), naming new images, whether a note's or canvas's text has a file's name in it however the link is written, and which pictures the editor's image tray offers, in what order and how many are drawn at a time. `keyboard.ts`: grid arrow moves, Tab order, the picture under the cursor and a picture's accessible name.
