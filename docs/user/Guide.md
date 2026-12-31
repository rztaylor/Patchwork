# Patchwork user guide

The [README](https://github.com/rztaylor/Patchwork#readme) shows what Patchwork does. This guide is for when you have installed it and want the details: how galleries and collages are made, every control in the editor, every setting, command and parameter, and what happens when you print.

A word on terms: an **image link** is the markdown for a picture, such as `![[photo.jpg]]` or `![alt](photo.jpg)`. A **block** is a gallery or a collage.

- [Galleries](#galleries)
- [Collages](#collages)
- [Making and editing blocks](#making-and-editing-blocks)
- [Single pictures](#single-pictures)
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

Put two or more image links on consecutive lines, with no blank line between them and nothing else in the paragraph, and they become a gallery:

```markdown
![[photo-01.jpg]]
![[photo-02.jpg]]
![[photo-03.jpg]]
```

![Three image links on consecutive lines, and the gallery of three canal photos they become, each with its caption on a band across the bottom](../media/markdown-to-gallery.jpg)

Both `![[wikilink]]` and `![alt](path)` links count, for PNG, JPEG, GIF, WebP, SVG, BMP, AVIF, HEIC and TIFF files. Images on the same line count too, with or without spaces between them, so pictures you drop in side by side become a gallery. To keep pictures that share a line apart, turn off **Also images on one line** in Settings: each such line then stays as Obsidian draws it, and the lines around it still form galleries.

Rows are justified: every row, the last one included, runs from edge to edge. Patchwork breaks rows where the pictures' shapes suit, so each row stays close to the row height you choose (120 to 480 pixels, 240 by default). No row is taller than 1.6 times that height. A row that would be taller is held at that height and cropped slightly to reach both edges, but never by more than a tenth of any picture's height. When that isn't enough, for example one or two pictures on a wide page, the row stays narrower than the page and is centred, so the pictures are shown almost whole instead of zoomed in. A row never holds more than **Most images per row** (4 by default), and narrow screens use fewer, so pictures never shrink to slivers.

![A gallery of six wildlife photos in two rows, each running the full width of the page](../media/gallery.jpg)

A few rules decide what becomes a gallery:

- A blank line ends a gallery, and a single picture is never one.
- A paragraph with any text in it is left alone.
- To keep one picture out of a gallery, add `pw:solo` to it: `![[photo.jpg|pw:solo]]`. Floated and centred pictures stay out too.
- In Reading view, galleries also work in lists and in callouts that are not collages. In Live Preview, only top-level paragraphs become galleries, so pictures indented under a list item stay separate there. Pictures in a code block are never a gallery.

## Collages

A collage is a callout of type `collage`. It arranges up to nine pictures in a layout, like a collage app:

```markdown
> [!collage]
> ![[a.jpg]]
> ![[b.jpg]]
> ![[c.jpg]]
```

![A collage callout in markdown, and the collage it becomes: two pictures, a panorama, then two more](../media/markdown-to-collage.jpg)

Plain `[!collage]` is **Auto**: Patchwork picks the layout, and the collage's shape, that crop your pictures least. To choose a layout yourself, name it, as in `[!collage-3b]`. There are 49 layouts for 2 to 9 pictures: grids, one large picture with smaller ones, a panorama across the top, middle or bottom, and bands of two wide pictures around a row of smaller ones. A layout's name never changes once released, so a note that names one keeps it.

<details>
<summary>All 49 layouts</summary>
<p>The numbers show which picture goes where, in the order they appear in the note. A layout's name is the number of pictures and a letter, as in <code>3b</code>.</p>
<img src="../media/layouts-2.svg" width="400" alt="Collage layouts for 2 images">
<img src="../media/layouts-3.svg" width="400" alt="Collage layouts for 3 images">
<img src="../media/layouts-4.svg" width="400" alt="Collage layouts for 4 images">
<img src="../media/layouts-5.svg" width="400" alt="Collage layouts for 5 images">
<img src="../media/layouts-6.svg" width="400" alt="Collage layouts for 6 images">
<img src="../media/layouts-7.svg" width="400" alt="Collage layouts for 7 images">
<img src="../media/layouts-8.svg" width="400" alt="Collage layouts for 8 images">
<img src="../media/layouts-9.svg" width="400" alt="Collage layouts for 9 images">
</details>

- Pictures fill the layout in the order they appear in the note. Blank `>` lines inside the callout don't split it.
- If the number of pictures doesn't match the layout you named, Patchwork uses the layout that crops least for that number, and in Live Preview a small badge says which one it used. A layout name that doesn't exist is treated as Auto. Nothing is ever dropped from the note.
- Pictures after the ninth are shown as a gallery straight after the collage, using your gallery settings.
- Only pictures go in the layout. A video, sound file or PDF in the callout is shown below the pictures, at its usual size, wherever its line stands among them.
- Collages suit pictures of one orientation, or a panorama with landscapes: Auto reshapes the collage so they are barely cropped. A mix of portraits and landscapes usually looks better as a gallery, because a collage crops them unless their order happens to suit a layout.
- Your image files are never merged or changed. The callout's border, icon and title are hidden, and fold markers are ignored.

## Making and editing blocks

### Inserting pictures

Run **Insert images** from the command palette. The editor opens empty, with thumbnails of the pictures in your vault and the cursor in the search box, so you can type part of a file name straight away. Click the pictures you want, or add some from your device. With the keyboard, press Tab to reach the pictures, the arrow keys to move between them and Enter to add one. What goes in depends on how many you add, and the editor's title and its Insert button say which:

- **One picture** goes in on its own, as an ordinary image line.
- **Two or more** go in as one gallery. If you have turned galleries off in Settings (**Lay out consecutive images**), they go in on consecutive lines and show as separate pictures.

**Insert gallery** opens the same editor and works the same way, except that it isn't available while galleries are turned off. **Insert collage** starts a collage, which needs at least two pictures. **Convert to collage** and **Convert to gallery** switch between the two before you insert; a collage is only offered once you have added two pictures.

Nothing in your note or vault changes until you press the Insert button. Cancel, Escape or clicking outside throws the draft away, and asks first if you have added pictures.

![The editor on a new gallery: three safari pictures added from the image list on the right, and the Insert gallery button at the bottom](../media/guide/insert.jpg)

If you select some image links before running the command, they fill the editor with their captions and settings. The ones you keep move into the new picture, gallery or collage when you press Insert; any other text you selected stays where it was. Image links shown as code are left alone, and what you make from pictures in a list goes after their list item. Images you add from your device, by pasting or dropping, are copied into your attachment folder only when you press Insert.

What you insert goes at the cursor, with blank lines around it so it never joins a gallery next to it, and never cuts one of these in two:

| If the cursor is in | It goes |
| --- | --- |
| a collage, callout or quote | after the whole block (before it, if the cursor is at its very start) |
| a list | after the whole top-level item, with everything under it (before it, if the cursor is at its very start) |
| a table | after the table (before it, if the cursor is at its very start) |
| an image link | at the end of that line |
| a code block | after it (before it, if it is never closed) |
| the note's properties | after them |

### The toolbar

In Live Preview, hover a gallery or collage to show its toolbar in the top corner (on a touch screen it is always shown):

![A gallery of safari photos with the pointer over its first picture. The toolbar sits inside the picture's top-left corner, with its three buttons labelled Edit layout, Edit source and Settings; the four-way arrow in the picture's top-right corner is labelled Drag to move](../media/guide/toolbar.jpg)

- **Edit layout** (pencil) opens the editor.
- **Edit source** (`</>`) puts the cursor in the block, so Live Preview shows its markdown for you to edit, until the cursor leaves it. A collage shows all its lines. A gallery shows its pictures one under another, as Live Preview shows any run of image lines. To see a gallery's lines as text, switch the note to Source mode, where galleries are not drawn.
- **Settings** (gear) opens the block's settings popover, described under [Gaps, corners, frames and height](#gaps-corners-frames-and-height).

With the keyboard, put the cursor in the block and run **Edit the gallery or collage at the cursor**.

A collage shown through an embedded note (`![[Another note]]`) has no toolbar and no Patchwork menu, since its lines are in that other note. Open that note to change it.

Galleries and collages stay drawn while you write around them. Up and Down stop on a block rather than jumping over it, and it shows an outline while the cursor is in it. Then:

- **Enter** opens the editor.
- Typing shows the block's lines, so you can see what you change. Nothing is typed into it.
- Up or Down again moves on past it. If the block is the last thing in the note, Down adds a line below it for you to write on.

To see a block's lines without the mouse, run **Show the lines of the gallery or collage at the cursor**.

![A gallery of three safari photos between two paragraphs, still laid out as one row, with an outline around it because the cursor is in it](../media/guide/gallery-cursor.jpg)

### The editor

The editor shows the block's pictures on one side and its options on the other. Every change is written to the note straight away, as plain markdown, and each change is a single undo step. **Done**, the close button (×), Escape or a click outside closes the editor, and so does leaving the note.

![The editor open on a five-picture collage with the third picture selected. On the right are the layouts, the height slider, the caption choice and the image list. Along the bottom are the image actions, the selected picture's caption, Convert to gallery and Done](../media/editor.jpg)

**Moving pictures.** In a collage, drag one picture onto another to swap them; the cell under the pointer is outlined. In a gallery, drag a picture between two others, and a bar shows where it will land. Clicking a picture only selects it, so you can pick another without moving anything. With the keyboard, select a picture and press Alt with the left or right arrow.

**Image actions.** Click a picture (or press Enter or Space on it) to select it. Its actions then appear along the bottom of the editor:

- **Shape** (galleries): Original, Square, 4:3, 3:2, 16:9, 3:4 or 2:3. It is saved as `pw:crop`.
- **Position**: choose the part of the picture that stays in view when it is cropped. It is saved as `pw:focus`.
- **Replace**: swap in a picture from your device, or paste one with Cmd/Ctrl+V.
- **Move out** (galleries): moves this picture out of the gallery, onto its own just below it. The other pictures stay one gallery.
- **Split here**: move this picture and the ones after it into a new gallery or collage below. It isn't offered on the first picture or in a new block. After a gallery split or move-out the editor closes, since the gallery has changed.
- **Remove**: removes the picture from the block. The file stays in your vault. A block that is already in your note keeps at least two pictures.

![The image actions for a gallery picture: Shape, set to Original, then Replace, Move out, Split here and Remove, with the picture's caption below, beside Convert to collage and Done](../media/guide/gallery-actions.jpg)

The text field below them is the picture's caption. Enter saves it and Escape puts back what was there. Captions can't contain `|`, `[`, `]` or line breaks, so the editor leaves those out. If the note changes while you type, for example through a sync, your caption stays with its picture. If the editor can no longer tell which picture that is, it says so and saves nothing.

**Position** opens a frame the shape of the picture's cell, with a rule-of-thirds grid. Drag the picture, or use the arrow keys: each press moves the focus point by 1%, or by 10% with Shift. Double-click or **Reset to centre** centres it, and **Done** or Escape takes you back to the editor. It is offered for collage pictures and for gallery pictures with a shape; other gallery pictures are always shown whole.

![Position open on a photo of a palace hall: the photo in a wide frame the shape of its collage cell, with a rule-of-thirds grid and the focus point written under it, and Reset to centre and Done at the bottom](../media/guide/position.jpg)

**Collage options.**

- **Layout**: thumbnails of the layouts for this number of pictures, after Auto.
- **Height**: makes the collage shorter or taller, from 0.5 to 1.5 times its shape (`pw:height`).
- **Fit to pictures** (with a named layout): gives the layout the shape that crops these pictures least, as Auto does (`pw:aspect`). **Use layout's shape** goes back to the layout's own shape.
- **Captions**: Lightbox only, or Overlaid on the pictures (`pw:captions`).

**Images.** Browse every image in your vault, or only those already in this note or in its folder: more load as you scroll, and a line says how many there are. Search to narrow the list. The **Sort** button beside the search field orders it by file name, modified time or created time, either way round; it starts with the most recently modified, and your choice is remembered. While you search, the best matches come first. Images already in the block are dimmed and ticked. Click an image to add it at the end, or to replace the selected picture. Drag one onto a collage cell to replace that picture, or into a gallery to insert it. **Add from your device** copies files into your attachment folder; you can also paste or drop images. While they are being saved the editor's controls are dimmed. An image file dropped from your desktop onto a collage cell replaces that picture. Dropped onto a gallery picture, or between two, it is added beside it (before it on its left half, after it on its right); no bar shows where. Dropped anywhere else in the editor, it is added at the end. A pasted image replaces the selected picture, or is added at the end if none is selected.

**Converting.** **Convert to collage** wraps a gallery in a callout with an automatic layout. **Convert to gallery** removes a collage's callout, along with the words of its title if it had one. A picture written in the title becomes part of the gallery. A collage with text between its pictures, or with an embed Patchwork doesn't recognise as a picture (a video or a note, say), can't be converted, because that would be lost.

**Undo and Redo** in the editor's header step through your changes.

To join two collages, delete the blank line between them and the second one's `> [!collage]` line.

### Right-click a picture

Right-click a picture in Live Preview, or tap-and-hold it on a touch screen, for Patchwork's actions in the **Patchwork** submenu, under Obsidian's own items. They run from the smallest change to the largest, then Edit, and Remove comes last:

- **Float left**, **Centre**, **Float right**, **Width** (a picture on its own): see [The Patchwork button](#the-patchwork-button).
- **Split gallery before this picture** (or collage): starts a new gallery or collage at this picture.
- **Join with the pictures above** or **below**: makes one gallery of this gallery or picture and the pictures next to it.
- **Edit gallery…** or **Edit collage…**: opens the editor.
- **Remove from gallery** or **Remove from collage**: takes the picture out of the note. The image file stays in your vault. A collage switches to a layout for one fewer picture, and a gallery or collage left with one picture becomes that picture on its own. A collage with a title, or with text written inside it, stays a collage, so your words are kept.

Each action is offered only where it would change something, writes plain markdown (blank lines between pictures) and is one undo step.

To move a picture, drag it by its four-way arrow (see [Moving a picture](#moving-a-picture)). Moving up or down, to the start or end of a gallery, or out of a gallery are also commands, for the keyboard.

![Obsidian's menu on the last picture of a gallery, with the Patchwork submenu open at the bottom: Split gallery before this picture and Join gallery with the pictures above, then Edit gallery…, and Remove from gallery last](../media/guide/picture-menu.jpg)

### Moving a picture

In Live Preview, drag a picture by its four-way arrow to move it. On a picture on its own, the arrow is the first button in the bar that shows when you hover it. On a gallery picture, it sits in the picture's top-right corner.

- While you drag, a line shows where the picture will land: across the note between paragraphs and blocks, or before a heading. Near the top or bottom of the note, the note scrolls.

  ![A photo of a river being dragged: it is dimmed in its old place, a small copy follows the pointer, and a line across the note, above the next heading, shows where it will land](../media/guide/drag-move.jpg)

- Over a gallery, the line stands upright in the gap where the picture will join. Drop a picture on its own there to add it to the gallery. Drag a gallery picture to another gap to reorder, into another gallery, or out between paragraphs to make it a picture on its own.
- Over another picture on its own, the line stands upright at its left or right edge. Drop there and the two become a gallery: over the left half, the dragged picture goes first; over the right half, second. Near the picture's top or bottom, the line goes back across the note, so you can still drop above or below it. A floated or centred picture can't be dropped on, but you can drag one into a gallery or onto another picture: it joins as an ordinary picture, losing its float or centring and keeping its caption and crop.

  ![The same photo dragged over a gallery of three: an upright line in the gap between the first two pictures shows where it will join](../media/drag.jpg)

- Over a collage, the whole collage is outlined. Drop the picture there and the collage's editor opens with it added at the end: move it, pick a layout, then choose **Add to collage**. The picture moves into the collage only then; **Cancel** leaves everything as it was. A floated or centred picture loses its float and width in the collage, and keeps its caption and crop. A collage that already holds nine pictures can't take another.

  ![A photo of a hornbill dragged over a collage of two: the collage is outlined and labelled "Drop to add to the collage"](../media/guide/drag-onto-collage.jpg)

- Escape cancels. Only the picture's line moves, as plain markdown, and one undo puts it back.
- Pictures in lists, quotes, tables and collages, and pictures sharing a line with text, have no arrow. A floated, centred or `pw:solo` picture can move, but never joins a gallery.

## Single pictures

A picture that isn't part of a gallery or collage can float beside your text, sit centred at its own size, be cropped to a shape, or be kept from growing too tall. Floating, centring and cropping work for a picture in a top-level paragraph of the note. They don't apply in lists, tables, callouts or collages, or to a picture wrapped in a link.

### Text beside a picture

Add `pw:float=left` or `pw:float=right` to a picture and the text after it wraps beside it, as in a magazine. Nothing floats unless you ask.

```markdown
![[harbour.jpg|The harbour at dawn|pw:float=right,40]]
We walked down to the harbour before breakfast. This text wraps to the left of the picture.
```

![A travel note being written in the editor: the text wraps beside a photo of a round moon gate, and the cursor stands after the last words typed, still showing their bold marks](../media/text-beside-picture.jpg)

- The number after the comma is the picture's width, from 20 to 60 percent of the column (`40` or `40%`). Without it, the **Default float width** from Settings applies (40% unless you change it).
- The wrap ends at the next heading, gallery, collage, ordinary picture, table, code block, math block, quote, callout or rule. A second floated picture starts below the first.
- If the column is too narrow to leave a comfortable line of text beside the picture (about 16 times the text size), as in a narrow pane or a small window, it shows as an ordinary picture instead.
- Text wraps in Live Preview, Reading view and print. In Live Preview, a blank line after the picture shows as an empty line beside it; leave it out to start the text level with the picture's top.

![In Live Preview, a photo of sand dunes above a lagoon floats on the left, with its hover bar showing and three paragraphs beside it](../media/guide/float-live-preview.jpg)

### Centred pictures

Many themes put a picture that is narrower than the page against the left edge. Add `pw:center` to centre it:

```markdown
![[lioness.jpg|The lioness|pw:center|300]]
```

![A portrait photo of a resting lioness, centred on the page below a heading, with a line of text under it](../media/guide/centred.jpg)

- The picture keeps its size. Put `pw:center` before a size such as `|300`, because Obsidian only reads the size when it comes last. The Patchwork button does this for you.
- Text after the picture starts on the line below it.
- It works in Reading view, Live Preview and print. A picture with `pw:float` as well floats instead.

### The Patchwork button

In Live Preview, hover a single picture and a Patchwork button (Patchwork's icon: one tall picture beside two small ones) appears after the four-way arrow, before Obsidian's own buttons. On a touch screen it is always shown. Click it for the picture's menu:

- **Float left**, **Centre**, **Float right**, or **Don't float or centre**, which puts it back as an ordinary picture. The current choice is ticked.
- **Width** (a floated picture): 25%, 33%, 40% or 50% of the column. A width you typed yourself, such as 37%, is listed and ticked too, and kept until you pick another.
- **Join with the pictures above** or **below**, where pictures sit next to it: makes them one gallery.
- **Edit picture…**: opens the Picture dialog (below).

Right-clicking the picture, or tap-and-hold on a touch screen, shows the same items under **Patchwork** in Obsidian's menu. Each change writes `pw:float` or `pw:center` into the picture's link and is one undo step.

<img src="../media/guide/picture-button.jpg" width="560" alt="A photo with its hover bar showing the four-way arrow, the Patchwork button (one tall panel beside two small ones), then Obsidian's zoom and source buttons. The menu from the Patchwork button lists Float left, Centre, Float right and a ticked Don't float or centre, then Edit picture…">

Turn off **Patchwork button** in Settings to hide the button; the menu is still there on right-click, and `pw:float` and `pw:center` typed by hand still work.

### Cropped pictures

Add `pw:crop` to a single picture to show it at a fixed shape, such as `![[gate.jpg|pw:crop=1:1]]` for a square. The picture keeps its width and fills the shape, and `pw:focus=x,y` picks the point to keep in view, from 0 to 100 percent across and down:

```markdown
![[moon-gate.jpg|The moon gate|pw:crop=1:1|pw:focus=50,60]]
```

- It works with a float, centring and the height limit: a floated picture keeps its width, and a cropped portrait is still no taller than the limit.
- Without Patchwork, or in a note with `patchwork: false`, the whole picture shows.

![The same photo of a pagoda twice: whole, as a landscape picture, and cropped to a square with pw:crop=1:1](../media/guide/cropped-picture.jpg)

### Editing a picture

Choose **Edit picture…** from a single picture's menu, or run **Edit the picture at the cursor**, to edit it in one place. The picture is shown on the left and its settings on the right:

![The Picture dialog on a photo of a moon gate. The 1:1 shape is chosen, so a square frame with a rule-of-thirds grid shows the part that stays in view. On the right are Alignment, set to Right, Width, Shape, Caption, Show caption and Replace](../media/picture-dialog.jpg)

- **Alignment**: None, Left, Centre or Right.
- **Width**: 25%, 33%, 40% or 50% of the column, for a picture that floats. For a centred or ordinary picture it is dimmed: those keep their own size.
- **Shape**: Original, or a fixed shape such as 1:1 or 16:9. With a shape chosen, a frame on the picture shows the part the page keeps. Drag on the picture, or use the arrow keys (1% a press, 10% with Shift), to choose what stays in view.
- **Caption**: Enter saves it, Escape puts back what was there.
- **Show caption**: On shows the caption in the note, under the picture or over it as **Single picture captions** in Settings says. Off keeps the caption in the picture's link without showing it.
- **Replace…**: pick another picture from your device. It keeps the alignment, width and shape.

Every change is made in the note at once, so Undo and Redo work as usual; **Done** closes the dialog.

### Tall pictures

Turn on **Limit the height of single pictures** in Settings, and a single picture is shown no taller than the **Maximum height** (500 pixels by default), keeping its shape, so a portrait doesn't push your text off the screen.

![The same note side by side. With the limit off, a portrait photo of a waterfall fills the page width and runs off the bottom of the window. With it on, the photo is a third of the size and the text after it is in view](../media/guide/height-limit.jpg)

- Nothing is written to your notes. Change the height and every open note follows at once. The limit applies on paper too.
- A picture you have given a size, such as `![[photo.jpg|300]]`, is shown at that size.
- Images sized by a theme, a snippet or another plugin, such as emoji and avatars, keep their size while they are no taller than the limit. A taller one is held to the limit at the width it was given, with the whole picture shown inside that space.
- The limit applies to notes open in a tab and on paper, not to hover previews or canvas cards.
- Galleries, collages and floated pictures aren't affected, nor are notes with `patchwork: false`. A centred picture is limited too, and stays centred.

## Gaps, corners, frames and height

Settings, Patchwork holds the defaults for every gallery and collage. To change one block, use its **Settings** button on the toolbar, or put the cursor in the block and run **Show the settings of the gallery or collage at the cursor**. A small popover opens.

- **A collage's popover** is titled "This collage" and changes that collage only. Its settings are saved in the collage's header, for example `> [!collage-3d|pw:gap=2 pw:radius=12 pw:height=1.2 pw:frame=thick pw:frame-color=white]`.
- **A gallery's popover** is titled "Galleries in this note" and changes every gallery in the note. Its settings are saved as the note's properties: `patchwork-gap`, `patchwork-radius`, `patchwork-row-height`, `patchwork-frame` and `patchwork-frame-color`. To style one gallery on its own, convert it to a collage. If Patchwork says it could not save a change, the note's properties have a mistake in them, such as a missing bracket: correct it in Source mode first.
- Each value shows whether it is the default or the block's own, with an arrow to reset it. **Reset to plugin defaults** clears them all in one undo step. Anything you haven't changed follows the plugin defaults, including later changes to them.
- A **frame** keeps pictures with similar edges from running into each other: None, Hairline or Thick, in Auto (follows the theme), White, Black, Grey or Accent. It takes no space, so the layout doesn't move.
![The settings popover on a collage with a thick frame: sliders for gap, corner radius and height, the frame and frame colour choices, and captions](../media/settings-popover.jpg)

- **Most images per row** is set only in Settings. The popover's **Plugin settings** link opens them.
- The popover's ✕ closes it, Tab stays inside it, and Escape returns you to the note.

## Captions

Write a caption after the pipe: `![[a.jpg|Lunch in Havana]]`. With the lightbox on, the captions of gallery and collage pictures always show there. In Settings, Patchwork, you choose whether they also show in the note:

- **Galleries:** Lightbox only, Underneath the pictures, or Overlaid on the pictures. A gallery's popover sets this for every gallery in its note (`patchwork-captions`).
- **Collages:** Lightbox only, or Overlaid. A collage's popover, or the editor, sets its own (`pw:captions=overlay` in its header).

- **Single pictures:** turned on for each picture in its Picture dialog (**Show caption**), which writes `pw:captions` into its link. **Single picture captions** sets whether they show Underneath the picture or Overlaid on it. A single picture doesn't open in the lightbox, so with Show caption off its caption isn't shown.

![The same photo of a moon gate twice, with its caption underneath the picture and overlaid on it](../media/guide/single-caption.jpg)

Galleries and collages start as Lightbox only. With the lightbox turned off, Lightbox only means captions don't show anywhere.

Overlaid captions stop at two lines, and small collage cells show none. Captions underneath are one line, so each row's pictures stay lined up, and they use your theme's muted text colour.

![A row of three wildlife photos with a caption under each](../media/captions.jpg)

The **Captions** settings choose the font (Interface, Text, Monospace, or Custom, where you list font names and the first one installed is used) and the size in notes and in the lightbox. **Captions over pictures** sets the background (None, which gives the text a soft shadow; Pill, around the text; or Band, across the picture), the text and background colours, and the background's opacity, with a live preview. These apply in the lightbox and to overlaid captions.

![The same overlaid caption, "Zebras in the dry bush", with each background: None, white text with a soft shadow; Pill, a dark rounded label around the text; Band, a dark strip across the bottom of the picture](../media/guide/caption-backgrounds.jpg)

A caption that is only a number, such as `2024`, or a size, such as `300x200`, would be read by Obsidian as a size, so the editor writes it as `pw:caption=2024`.

## Lightbox

Click or tap a picture in a gallery or collage to see it full size, with its caption on the bottom edge of the picture. A counter shows where you are, such as "5 / 6".

![A photo of a hornbill shown full size over the dimmed note, with its caption on a band, arrows at either side and a 5 of 6 counter](../media/lightbox.jpg)

- **Move** with the on-screen arrows, the left and right arrow keys, or a swipe. The lightbox stops at the first and last picture rather than wrapping round. It shows only the pictures of the gallery or collage you clicked, not those of a note embedded in it (`![[Another note]]`).
- **Zoom** by scrolling or pinching, double-click to zoom in and out, or press `+` and `-` (and `0` to reset). Drag to look around while zoomed. The caption hides while you are zoomed in.
- **Close** with ×, Escape, a tap on the background, or a swipe down.

In Live Preview, clicking a picture moves the text cursor just outside its gallery or collage, to the line above or below, whichever is nearer where you clicked. The note stays where it is when you close the lightbox, and what you type next goes in beside the pictures.

With the keyboard: in Reading view, Tab to a picture and press Enter or Space. In Live Preview, put the cursor in the block and run **Show the gallery or collage at the cursor in the image viewer**.

Single pictures keep Obsidian's own behaviour, and so does a click with Cmd, Ctrl, Shift or Alt held. Turn off **Open images in the lightbox** in Settings to use Obsidian's behaviour everywhere.

## Printing and PDF export

Printing and **Export to PDF** never cut a picture in half at a page edge.

- A gallery continues on the next page only between rows. A collage continues only where no picture spans the break; a layout whose columns never line up prints whole.
- The heading or line just above a gallery or collage stays with it.
- Gallery rows are fitted to the page width.
- A floated picture is checked again against the page width: if there isn't room for text beside it, it prints as an ordinary picture. One that doesn't fit at the foot of a page moves to the next page rather than being cut.
- The toolbar, the Patchwork button and badges don't print.

## Turning Patchwork off in one note

Add `patchwork: false` to a note's properties (`no` or `off` work too), run **Patchwork: Turn on or off in this note**, or untick **Use Patchwork in this note** in a block's popover. That note's pictures are then shown just as Obsidian shows them: galleries as stacked pictures, and collages as ordinary callouts with their box, icon and "Collage" title. The change shows at once in Live Preview and Reading view, both ways, without reopening the note.

## Settings

Everything is in Settings, Patchwork, grouped by where it applies. You can also type a setting's name, such as "gap" or "caption", into the search at the top of Settings. Changes apply at once, and settings changed on another device through Obsidian Sync apply without a restart. A few settings appear only when they matter: a frame colour once that frame is chosen, Maximum height once the limit is on, Custom font for the Custom font choice, Size in the lightbox while the lightbox is on, and the background colour and opacity once a caption background is chosen.

<img src="../media/guide/settings.jpg" width="520" alt="The top of Settings, Patchwork: the Galleries group, with Lay out consecutive images and Also images on one line on, sliders for most images per row, row height, gallery gap and gallery corner radius, the gallery frame choice and the gallery captions menu">

| Group | Setting | Range and default |
| --- | --- | --- |
| Galleries | Lay out consecutive images | On |
| | Also images on one line | On |
| | Most images per row | 2 to 8, default 4 |
| | Row height | 120 to 480 px, default 240 |
| | Gallery gap; Gallery corner radius | 0 to 24 px, default 8 |
| | Gallery frame; Gallery frame colour | None; Auto |
| | Gallery captions | Lightbox only |
| Collages | Collage gap; Collage corner radius | 0 to 24 px, default 8 |
| | Collage height | 0.5 to 1.5, default 1 |
| | Collage frame; Collage frame colour | None; Auto |
| | Collage captions | Lightbox only |
| Single pictures | Default float width | 20% to 60%, default 40% |
| | Patchwork button | On |
| | Single picture captions | Underneath the picture |
| | Limit the height of single pictures | Off |
| | Maximum height | 200 to 1600 px, default 500 |
| Lightbox | Open images in the lightbox | On |
| Captions | Font; Custom font | Interface |
| | Size in notes | 0.7 to 1.2, default 1 |
| | Size in the lightbox | 0.75 to 1.5, default 1 |
| Captions over pictures | Background | None |
| | Text colour; Background colour | White; black |
| | Background opacity | 0% to 100%, default 55% |

**Lay out consecutive images** turns galleries on or off; collages and single pictures aren't affected. **Reset to defaults**, at the bottom, puts every setting back.

## Commands

Run these from the command palette, where they start with "Patchwork:". None has a default hotkey; you can assign one in Settings, Hotkeys.

| Command | What it does |
| --- | --- |
| Insert images | Opens the editor to add one picture, or several as a gallery, at the cursor |
| Insert gallery | Opens the editor on a new gallery at the cursor; one picture goes in on its own |
| Insert collage | Opens the editor on a new collage at the cursor |
| Edit the gallery or collage at the cursor | Opens the editor for the block the cursor is in |
| Edit the picture at the cursor | Opens the Picture dialog for the single picture the cursor is on |
| Show the settings of the gallery or collage at the cursor | Opens that block's settings popover |
| Show the lines of the gallery or collage at the cursor | Shows the block's markdown lines until the cursor leaves it |
| Show the gallery or collage at the cursor in the image viewer | Opens the lightbox on the picture the cursor is on (while the lightbox is on) |
| Float the picture at the cursor left / right | Writes `pw:float` into that picture |
| Centre the picture at the cursor | Writes `pw:center` into that picture |
| Stop floating or centring the picture at the cursor | Removes both |
| Split the gallery or collage before the picture at the cursor | As Split in the picture menu |
| Move the picture at the cursor out of its gallery | The other pictures stay one gallery, and this one goes on its own just below it |
| Move the picture at the cursor to the start / end of its gallery | Makes it the first or last picture of its gallery; the others keep their order |
| Join the picture or gallery at the cursor with the pictures above / below | As Join in the picture menu |
| Move the picture at the cursor up / down | Moves a picture on its own past the next paragraph or block; the cursor follows the picture |
| Turn on or off in this note | Adds or removes `patchwork: false` |

The float, centre, split, move out, join and move commands (including move to start or end) appear only when they would change the note.

In the editor, the lightbox and the settings popover, Tab and Shift+Tab stay inside. In the editor, the image list is a single Tab stop: the arrow keys, Home and End move through it, and Enter adds or replaces.

Where you choose the part of a picture that stays in view (**Position** in the editor, and the picture in the Picture dialog), the arrow keys move the focus point by 1% and Shift with an arrow key by 10%. Several presses in a row are one step for Undo, and Undo straight after a press takes back just that move.

## Parameters and properties

Parameters go after a pipe in an image link, and never change the link itself. Plain text there is the caption.

| Parameter | Meaning |
| --- | --- |
| `pw:focus=x,y` | The point of the picture to keep in view when it is cropped, from 0 to 100 percent across and down |
| `pw:crop=16:9` | Give a picture a fixed shape, in a gallery or on its own; any ratio can be written by hand, as `16:9` or `16/9` |
| `pw:solo` | Never include this picture in a gallery |
| `pw:float=right,40` | Float this picture `left` or `right` and wrap the text beside it; the optional number is its width, 20 to 60 percent of the column |
| `pw:captions` | Show a single picture's caption in the note |
| `pw:center` | Centre this picture in the column at its own size |
| `pw:caption=2024` | A caption that is only a number |

A link's own ending, after a `#`, belongs to Obsidian and is left as written. From Obsidian 1.16, `![[diagram.png#invert]]` shows a picture with its colours inverted in dark mode, for diagrams drawn black on white. Patchwork shows it the same way in galleries, collages, the editor and the lightbox.

A collage's header can hold its own settings: `pw:gap`, `pw:radius`, `pw:height` (0.5 to 1.5), `pw:frame` (`none`, `hairline`, `thick`), `pw:frame-color` (`auto`, `white`, `black`, `grey`, `accent`), `pw:captions` (`lightbox`, `overlay`) and `pw:aspect` (a shape kept by the editor). They can be separated by spaces or commas, and the `pw:` prefix is optional there. Any other word you write there, such as one your own CSS snippet uses, is left alone when Patchwork changes a setting.

A note's properties can hold settings for its galleries: `patchwork-gap`, `patchwork-radius` (0 to 24), `patchwork-row-height` (120 to 480), `patchwork-frame`, `patchwork-frame-color`, `patchwork-captions` (`lightbox`, `under`, `overlay`), and `patchwork: false` (or `no`, or `off`) to turn Patchwork off in that note.

## Without the plugin

Galleries are plain consecutive images, collages are ordinary callouts, and floated or centred pictures are ordinary pictures, so nothing is lost if you turn Patchwork off or uninstall it. Parameters become part of a picture's alt text, and properties stay ordinary properties.

![The same section of a note side by side. With Patchwork on, three photos of arches form a collage. With it off, the collage is an ordinary callout titled Collage, with its pictures stacked one under another](../media/without-plugin.jpg)

## Known limits

- Desktop only for now. Phones and tablets follow in a later release, once Patchwork has been checked on real devices.
- Galleries aren't laid out inside tables.
- In Live Preview, only top-level paragraphs become galleries.
- Images wrapped in links are left as they are: no layout and no lightbox.
- You can't define layouts of your own, though new layouts may join the built-in set.
