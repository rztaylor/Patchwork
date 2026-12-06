# Patchwork user guide

The [README](https://github.com/rztaylor/Patchwork#readme) shows what Patchwork does. This guide is the reference for people who have installed it: every rule, setting, parameter and command.

- [Galleries](#galleries)
- [Collages](#collages)
- [The editor](#the-editor)
- [Inserting a gallery or collage](#inserting-a-gallery-or-collage)
- [Text beside a picture](#text-beside-a-picture)
- [Centred pictures](#centred-pictures)
- [Tall pictures](#tall-pictures)
- [Gaps, corners, frames and height](#gaps-corners-frames-and-height)
- [Captions](#captions)
- [Lightbox](#lightbox)
- [Printing and PDF export](#printing-and-pdf-export)
- [Turning Patchwork off in one note](#turning-patchwork-off-in-one-note)
- [Settings](#settings)
- [Commands](#commands)
- [Parameters and properties](#parameters-and-properties)
- [Without the plugin](#without-the-plugin)
- [Known limits](#known-limits)

## Galleries

Two or more image embeds on consecutive lines, with no blank line between them and nothing else in the paragraph, become a gallery.

```markdown
![[photo-01.jpg]]
![[photo-02.jpg]]
![[photo-03.jpg]]
```

- Both `![[wikilink]]` and `![alt](path)` embeds count. With **Also images on one line** turned on in Settings, images on the same line separated by spaces count too.
- Rows are justified: every row, including the last, runs from edge to edge. Row breaks follow the pictures' shapes, so each row stays close to the row height you choose (120 to 480 pixels, default 240). No row is taller than 1.6 times that height; a row that would be taller is cropped slightly instead.
- A row never holds more than **Most images per row** (default 4). Narrow screens use fewer, so rows do not shrink to slivers.
- A blank line ends a gallery. To keep one picture out, add `pw:solo`: `![[photo.jpg|pw:solo]]`.
- A single picture is never a gallery, and a paragraph with any text in it is left alone.
- In Reading view, galleries also work in lists and in callouts that are not collages. In Live Preview, only top-level paragraphs become galleries.
- In Live Preview, clicking a picture opens the lightbox, so each gallery has a small `</>` button (on hover, always on touch) that shows its markdown for editing.

## Collages

A collage is a callout of type `collage`. It arranges up to nine pictures in a layout.

```markdown
> [!collage]
> ![[a.jpg]]
> ![[b.jpg]]
> ![[c.jpg]]
```

- `[!collage]` is Auto: it picks the layout, and the collage's shape, that crop your pictures least. `[!collage-3b]` names a layout.
- There are 49 layouts for 2 to 9 pictures: grids, one large with smaller ones, layouts with a panorama across the top, middle or bottom, and bands of two wide pictures around a row of smaller ones. The README shows them all. A layout's name never changes once released, so a note that names one keeps its layout.
- Pictures fill the layout in the order they appear in the note. Blank `>` lines inside the callout do not split it.
- If the number of pictures does not match the named layout, the nearest layout for that number is used, and in Live Preview a small badge says so. Nothing is dropped from the note.
- A collage holds up to nine pictures. Any after the ninth are shown as a gallery straight after it, at the collage's spacing.
- Collages suit pictures of one orientation, or a panorama with landscapes: Auto reshapes the collage so they are barely cropped. A mix of portraits and landscapes is usually better as a gallery, because a collage crops them unless their order happens to match a layout.
- Your image files are never merged or changed. The callout's border, icon and title are hidden, and callout fold markers and titles are ignored.

## The editor

In Live Preview, hover a gallery or collage for its toolbar: **Edit layout**, **Edit source** and **Settings**. Edit layout opens the editor. With the keyboard, put the cursor in the block and run **Edit the gallery or collage at the cursor**.

Every change is written to the note at once, as plain markdown, and each one is a single undo step. Done, Escape or clicking outside closes the editor. It also closes if you leave its note.

- **Move pictures.** In a collage, drag one picture onto another to swap them; the cell under the pointer is outlined. In a gallery, drag a picture between two others; a bar shows where it will land. You can also tap one picture and then another to swap them, or select a picture and use Alt and the arrow keys.
- **Picture actions.** Click a picture to select it, then: **Shape** (galleries: Original, Square, 4:3, 3:2, 16:9, 3:4 or 2:3, written as `pw:crop`), **Position** (choose the part of the picture that stays in view when it is cropped, written as `pw:focus`), **Replace** (from your device, or paste with Cmd/Ctrl+V), **Split here** (collages: move this picture and the ones after it into a new collage below) and **Remove** (from the note only; the file stays in your vault). The text field under them is the picture's caption.
- **Position** opens a frame the shape of the picture's cell, with a rule-of-thirds grid. Drag the picture, or use the arrow keys; double-click or Reset centres it. It is offered for collage pictures and for gallery pictures with a shape; other gallery pictures are shown whole.
- **Layout** (collages). Thumbnails of the layouts for this number of pictures, after Auto.
- **Height** (collages). Makes the collage shorter or taller, from 0.5 to 1.5 times its shape (`pw:height`).
- **Fit to pictures** (collages with a named layout). Gives the layout the shape that crops these pictures least, as Auto does (`pw:aspect`). **Use layout's shape** goes back to the layout's own shape.
- **Captions** (collages). Lightbox only, or Overlaid on the pictures (`pw:captions`).
- **Images.** Search your vault, or show the images already in this note or in its folder. Images already in the block are dimmed and ticked. Click an image to add it at the end, or to replace the selected picture. Drag one into a collage cell to replace it, or into a gallery to insert it. **Add from your device** copies files into your attachment folder; you can also paste or drop images.
- **Convert to gallery** and **Convert to collage** add or remove the callout around the pictures.
- Undo and Redo in the editor's header (or Cmd/Ctrl+Z) step through your changes.

To join two collages, delete the blank line between them and the second one's `> [!collage]` line.

## Inserting a gallery or collage

Run **Insert gallery** or **Insert collage**. The editor opens on a new, empty block; the note and your vault are untouched until you press **Insert**, which needs at least two pictures. Cancel, Escape or clicking outside throws the draft away, asking first if you have added pictures.

If you select image embeds first, they fill the new block, with their captions and settings. Those you keep move into it when you press Insert; other selected text and images stay in the note. Images from your device, pasted or dropped, are copied into your attachment folder only when you press Insert.

### Where a new block goes

The new block goes at the cursor, with blank lines to keep it apart from the text around it. It never cuts something in two:

| If the cursor is in | The new block goes |
| --- | --- |
| a collage, callout or quote | after the whole block |
| a table | after the table |
| an image link | at the end of that line |
| a code block | after it (before it, if it is never closed) |
| the note's properties (frontmatter) | after them |

## Text beside a picture

Add `pw:float=left` or `pw:float=right` to a single picture and the text after it wraps beside it, as in a magazine. Nothing floats unless you ask.

```markdown
![[harbour.jpg|The harbour at dawn|pw:float=right,40]]
We walked down to the harbour before breakfast. This text wraps to the left of the picture.
```

- The number after the comma is the picture's share of the column, from 20 to 60 percent. Without it (`pw:float=right`), the **Default float width** from Settings applies (40%).
- The wrap ends at the next heading, gallery, collage, ordinary picture, table, code block, quote, callout or rule. A second floated picture starts below the first.
- Where fewer than about sixteen characters of text would fit beside it, on a phone or in a narrow pane, the picture shows as an ordinary picture instead.
- Text wraps in Reading view and in print. Live Preview shows the picture at its width and side, with the text below it and a dashed box where the text will wrap.
- Pictures in lists, tables, callouts and collages, and pictures wrapped in a link, do not float. A floated picture is never part of a gallery.
- In Live Preview, hover a picture for **Left**, **Centre**, **Right** and **None** buttons, next to Obsidian's own. **Alignment buttons** in Settings hides them.

## Centred pictures

Many themes put a picture that is narrower than the page against the left edge. Add `pw:center` to centre one picture, or use the **Centre** button.

```markdown
![[lioness.jpg|The lioness|pw:center|300]]
```

- The picture keeps its size. Put `pw:center` before a size such as `|300`: Obsidian only reads the size when it comes last. The button does this for you.
- Text after the picture starts on the line below it.
- It works in Reading view, Live Preview and print, for the same pictures that can float. A picture with `pw:float` as well floats instead.

## Tall pictures

Turn on **Limit the height of single pictures** in Settings and a single picture is shown no taller than the **Maximum height** (500 pixels by default), keeping its shape, so a portrait is not a tower that pushes your text off the screen.

- Nothing is written to your notes. Change the height and every open note follows at once.
- A picture you have given a size (`![[photo.jpg|300]]`) is shown at that size, as are pictures sized by other plugins.
- Galleries, collages and floated pictures are not affected, nor are notes with `patchwork: false`. A centred picture is limited too, and stays centred.

## Gaps, corners, frames and height

Settings, Patchwork holds the defaults for every gallery and collage. The **Settings** button on a block's toolbar opens a small popover for that block. With the keyboard, put the cursor in the block and run **Show the settings of the gallery or collage at the cursor**.

- A **frame** keeps pictures with similar edges apart: None, Hairline or Thick, in Auto (follows the theme), White, Black, Grey or Accent. It takes no space, so layouts do not move.
- **A collage's popover** changes that collage only. Its settings are saved in its header, for example `> [!collage-3d|pw:gap=2 pw:radius=12 pw:height=1.2 pw:frame=thick pw:frame-color=white]`.
- **A gallery's popover** changes every gallery in that note. Its settings are saved as properties of the note: `patchwork-gap`, `patchwork-radius`, `patchwork-row-height`, `patchwork-frame` and `patchwork-frame-color`. To style one gallery on its own, convert it to a collage.
- Each value shows whether it is the default or the block's own, with a reset arrow. **Reset to plugin defaults** clears them all in one undo step. Anything you have not changed follows the plugin defaults, including later changes to them.
- **Most images per row** is set only in Settings. The popover's **Plugin settings** link opens them.

## Captions

Write a caption after the pipe: `![[a.jpg|Lunch in Havana]]`. It always shows in the lightbox. In Settings, Patchwork, choose whether captions also show in the note:

- **Galleries:** Lightbox only, Underneath the pictures, or Overlaid on the pictures. A gallery's popover sets this for every gallery in its note (`patchwork-captions`).
- **Collages:** Lightbox only, or Overlaid. A collage's popover, or the editor, sets its own (`pw:captions=overlay` in its header).
- Overlaid captions stop at two lines, and small collage cells show none. Captions underneath are one line, and each row keeps its pictures lined up.
- A caption that is only a number would be read as a size, so the editor writes it as `pw:caption=2024`.
- **Captions** in Settings sets the font (Interface, Text, Monospace, or a font you name) and the size in notes and in the lightbox. **Captions over pictures** sets their background (none, a pill around the text, or a band across the picture), text colour, background colour and opacity, with a preview. These apply in the lightbox and to overlaid captions; captions underneath use your theme's text colour.

## Lightbox

Click or tap a picture in a gallery or collage to open it. Left and right arrows (or swipe) move through the same gallery or collage, scroll or pinch zooms, and Escape or a tap on the background closes it. The caption sits on the bottom edge of the picture and hides while you zoom in.

With the keyboard: in Reading view, Tab to a picture and press Enter. In Live Preview, put the cursor in the block and run **Show the gallery or collage at the cursor in the image viewer**.

Other pictures keep Obsidian's own behaviour. Turn the lightbox off in Settings to use Obsidian's behaviour everywhere.

## Printing and PDF export

Printing and **Export to PDF** never cut a picture at a page edge.

- A gallery continues on the next page only between rows. A collage continues only where no picture spans the line; a layout whose columns never line up prints whole.
- The heading or line just above a gallery or collage stays with it.
- Gallery rows are fitted to the page width. The toolbar does not print.
- A floated picture is checked again against the page width, and moves to the next page rather than being cut.

## Turning Patchwork off in one note

Add `patchwork: false` to a note's properties, run **Turn Patchwork on or off in this note**, or untick **Use Patchwork in this note** in a block's popover. That note's pictures are then shown as Obsidian shows them.

## Settings

Settings, Patchwork, grouped by where each setting applies. Changes apply at once, and settings changed by Obsidian Sync on another device apply without restarting.

| Group | Settings |
| --- | --- |
| Galleries | Lay out consecutive images; Also images on one line; Most images per row (2 to 8, default 4); Row height (120 to 480 px, default 240); Gap between images; Corner radius; Frame; Frame colour; Captions |
| Collages | Gap between images; Corner radius; Collage height (0.5 to 1.5, default 1); Frame; Frame colour; Captions |
| Single pictures | Default float width (20% to 60%, default 40%); Alignment buttons; Limit the height of single pictures; Maximum height (default 500 px) |
| Lightbox | Open images in the lightbox |
| Captions | Font; Size in notes; Size in the lightbox |
| Captions over pictures | Background; Text colour; Background colour; Background opacity |
| Notes | How to turn Patchwork off in one note |

Gaps and corner radii run from 0 to 24 pixels, default 8. Frames default to None.

## Commands

None has a default hotkey; assign one in Settings, Hotkeys.

| Command | What it does |
| --- | --- |
| Insert gallery | Opens the editor on a new gallery at the cursor |
| Insert collage | Opens the editor on a new collage at the cursor |
| Edit the gallery or collage at the cursor | Opens the editor for the block the cursor is in |
| Show the settings of the gallery or collage at the cursor | Opens that block's settings popover |
| Show the gallery or collage at the cursor in the image viewer | Opens the lightbox on the picture the cursor is on |
| Float the picture at the cursor left / right | Writes `pw:float` into that picture |
| Centre the picture at the cursor | Writes `pw:center` into that picture |
| Stop floating or centring the picture at the cursor | Removes both |
| Turn Patchwork on or off in this note | Adds or removes `patchwork: false` |

In the editor and the lightbox, Tab and Shift+Tab stay inside the dialog. In the editor, the image list is one Tab stop: the arrow keys, Home and End move through it, and Enter adds or replaces.

## Parameters and properties

Parameters go after a pipe in an image embed and never change the link. Plain text there is the caption.

| Parameter | Meaning |
| --- | --- |
| `pw:focus=x,y` | The point of the picture (0 to 100 percent across and down) to keep in view when it is cropped |
| `pw:crop=16:9` | Give a gallery picture a fixed shape; any ratio can be written by hand |
| `pw:solo` | Never include this picture in a gallery |
| `pw:float=right,40` | Float this picture `left` or `right` and wrap the text beside it; the optional number is its width in percent of the column (20 to 60) |
| `pw:center` | Centre this picture in the column at its own size |
| `pw:caption=2024` | A caption that is only a number |

A collage's header can hold its own settings: `pw:gap`, `pw:radius`, `pw:height` (0.5 to 1.5), `pw:frame` (`none`, `hairline`, `thick`), `pw:frame-color` (`auto`, `white`, `black`, `grey`, `accent`), `pw:captions` (`lightbox`, `overlay`) and `pw:aspect` (a shape kept by the editor).

A note's properties can hold settings for its galleries: `patchwork-gap`, `patchwork-radius` (0 to 24), `patchwork-row-height` (120 to 480), `patchwork-frame`, `patchwork-frame-color`, `patchwork-captions` (`lightbox`, `under`, `overlay`), and `patchwork: false` to turn Patchwork off in that note.

## Without the plugin

Galleries are plain consecutive images, collages are normal callouts, and floated or centred pictures are ordinary pictures, so nothing is lost if you turn off or uninstall Patchwork. Parameters become part of a picture's alt text, and properties are ordinary properties.

## Known limits

- Galleries are not applied inside tables.
- In Live Preview, only top-level paragraphs become galleries, and text does not wrap beside a floated picture.
- Images wrapped in links are left alone: no layout and no lightbox.
- There are no layouts of your own; new layouts can join the built-in set.
