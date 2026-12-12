# Changelog

All notable changes are recorded here. Format follows Keep a Changelog.

## [Unreleased]

### Added
- Drag a single picture to another place in the note by the four-way arrow, the first button in its hover bar. A line shows where it will land, between paragraphs or before a heading, and the note scrolls when you near its top or bottom. Escape cancels; undo puts it back. Only the picture's line moves.
- Drag a picture onto a collage to add it: the collage is outlined, and dropping opens its editor with the picture added. Arrange it, then **Add to collage** moves the picture in, as one undo step; Cancel leaves the note as it was.
- Drag a picture into a gallery, by the same four-way arrow: over a gallery the line stands upright in the gap where it will join. Gallery pictures have the grip too, in their top-right corner, so they can be reordered, moved to another gallery or dragged out on their own.
- **Edit picture…** in a single picture's menu, and the command **Edit the picture at the cursor**, open a Picture dialog: the picture with a crop frame you drag to choose what stays in view, beside its caption, alignment, width, shape and Replace. Every change is plain markdown in the note.
- A single picture's caption can show in the note, under the picture or over it, as gallery and collage captions can (**Show caption** in the Picture dialog, or `pw:captions`). The new **Single picture captions** setting chooses underneath or overlaid.
- A single picture can be cropped to a shape with `pw:crop`, such as `pw:crop=1:1` for a square, with `pw:focus` choosing the point kept in view, as gallery pictures already could. It works with floated and centred pictures and the height limit. The lightbox, and Obsidian without Patchwork, show the whole picture.
- **Remove from gallery** and **Remove from collage** in a picture's Patchwork menu take the picture out of the note without opening the editor. The image file stays in your vault, and undo brings the picture back.
- In Obsidian 1.13 or later, Patchwork's settings show up when you search Settings, for example for "gap" or "caption". Settings that exist for both galleries and collages are now named for each (Gallery gap, Collage gap, and so on), so every result is clear.
- Right-click a picture in Live Preview to split a gallery or collage before it, move it out of its gallery, join galleries, move a single picture up or down, or open the editor. The actions are in a **Patchwork** submenu under Obsidian's own items, and are also commands for the picture at the cursor.
- The editor offers **Split here** and **Move out** for gallery pictures. Move out, here and in the picture menu, leaves the rest of the gallery whole and puts the picture on its own just below it.
- **Move to start of gallery** and **Move to end of gallery**, in a gallery picture's Patchwork menu and as commands, make a picture lead or close its gallery without opening the editor.
- A floated picture's width can be picked from its menu (25%, 33%, 40% or 50%), so it no longer has to be typed.

### Changed
- Shorter picture menus: Move up, Move down, Move to start or end of gallery and Move out of gallery are gone from the right-click menu and the Patchwork button, as dragging the picture does each in one go. Their commands stay, for the keyboard.
- A gallery in Live Preview stays drawn while you write next to it or move the cursor into it; it no longer turns into a column of full-size pictures. With the cursor in it, it is outlined: **Enter** opens the editor, and typing or the toolbar's **Edit source** button shows its lines. Up and Down stop on a gallery instead of jumping over it. New command: **Show the lines of the gallery at the cursor**.
- A single picture's four alignment buttons are replaced by one **Patchwork button** in its hover bar. It opens the picture's menu, with Float left, Centre, Float right, Don't float or centre, Width and Move. The same items are under **Patchwork** when you right-click the picture. The **Alignment buttons** setting is now **Patchwork button**; if you had turned it off, turn the new one off again. Notes need no change.
- Pictures on the same line now form a gallery by default, with or without spaces between them, so pictures dropped in side by side are laid out without changing a setting. If you had the setting off, it is switched on once after the update; turn it off again in Settings and it stays off.
- With **Also images on one line** off, a line holding several pictures no longer stops the pictures around it from forming a gallery: it stays as drawn and splits the gallery instead.

### Fixed
- Opening the editor dialog or the Picture dialog by command now closes the other one first, as the toolbar already did.
- In the lightbox, a click on the picture no longer closes it, so a double-click zooms in and out again; a double-tap zooms on touch screens; and pressing the right mouse button no longer pans a zoomed picture.
- In the editor dialog, the picture being dragged shows above the dialog, centred on the pointer and at full strength, instead of behind or beside it.
- Dragging a picture onto a collage that already shows the same picture, then removing the added copy in the editor, no longer takes the picture out of its old place.
- If the note changes while a collage's new images are being saved, those images are deleted again instead of being left in the vault.
- A malformed Patchwork setting in a picture's link, such as `pw:` on its own, is ignored instead of showing as the caption, and a caption that looks like a setting is saved so it reads back as typed.
- A collage written as an example inside a code block, or in a note's properties, is no longer treated as a collage: Split, Remove and the editor leave it alone.
- Right-clicking a picture in a gallery or collage in Live Preview no longer shows it, and often the picture after it, as selected.

## [1.0.2] - 2026-12-07

Nothing changes in how notes look. This release cleans up what the community directory's automated review flags, to raise Patchwork's review score.

### Changed
- Patchwork builds its elements with Obsidian's own helpers.
- Galleries and collages size themselves with CSS variables rather than inline sizes, so printing and PDF export resize them without forcing styles with `!important`.

## [1.0.1] - 2026-12-07

### Fixed
- Patchwork can be installed from the community directory: its automated review flagged three places that cleared a picture's focal point by setting a style directly. Nothing changes in how notes look.

## [1.0.0] - 2026-12-07

The first release. Patchwork arranges the pictures in your notes into galleries and collages that fit each picture's shape and crop as little as possible, using only the markdown you already write. Turn it off and every picture is still there, in order.

Desktop only for now. Phones and tablets follow in 1.1, once Patchwork has been checked on real devices.

### Added
- Galleries: pictures on consecutive lines become justified rows that run edge to edge, follow each picture's shape and reflow with the window. Choose the row height, gap, corners and frames in Settings, or for one note from a gallery's gear.
- Collages: wrap pictures in a `[!collage]` callout and Patchwork picks the layout and shape that crop them least, or choose from 49 layouts for 2 to 9 pictures, panoramas and bands included. Each collage can have its own height, gap, corners, frame and captions. Your image files are never changed.
- A visual editor for galleries and collages: drag to rearrange, add, replace or remove pictures, pick a layout, crop a gallery picture to a shape, choose the part of each picture that stays in view, split a collage, and convert between gallery and collage. Insert gallery and Insert collage open it on a new block.
- Single pictures can float beside your text (`pw:float=left` or `right`, with a width), be centred at their own size (`pw:center`), or be kept from towering over the page with a maximum height. Left, Centre, Right and None buttons sit in Obsidian's own hover bar on the picture.
- Captions under or over gallery pictures, over collage pictures, and in the lightbox, with their own font, size, colour and background.
- A lightbox: click a gallery or collage picture to see it full size, zoom in, and step through the block in note order.
- Printing and Export to PDF never cut a picture at a page edge, and keep a heading with the gallery or collage it introduces.
- Full keyboard and screen reader use: Tab to pictures, open them with Enter, and commands to edit, view or change the settings of the block at the cursor.
- Turn Patchwork off for one note with `patchwork: false` in its properties.
- Settings changed on another device through Obsidian Sync apply at once.

See the [user guide](https://github.com/rztaylor/Patchwork/blob/main/docs/user/Guide.md) for every setting, command and parameter.
