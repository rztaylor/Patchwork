# Patchwork

Patchwork turns runs of images in your notes into tidy justified galleries and template-based collages, with a lightbox. Everything is stored as ordinary markdown, so your notes keep working without the plugin.

<!-- TODO media: hero GIF (G1) and screenshot S1. Use absolute raw.githubusercontent.com URLs; relative paths do not load in Obsidian's plugin browser. See docs/dev/guides/Marketing-Plan.md. -->

## Why Patchwork

- **No syntax to learn.** Two or more image embeds on consecutive lines become a gallery.
- **Plain markdown.** A collage is a normal callout. Without the plugin it shows as stacked images.
- **Edit visually or in source.** Every visual edit rewrites the markdown and is a single undo step.

## Quick start

1. Put images on consecutive lines, with no blank line between them:

   ```markdown
   ![[photo-01.jpg]]
   ![[photo-02.jpg]]
   ![[photo-03.jpg]]
   ```

2. Or run the command **Insert gallery** or **Insert collage**, add your images (and choose a collage layout if you like), then press **Insert**.
3. Click any image to open the lightbox.

## Galleries

- Rows are justified: every row, including the last, runs from edge to edge.
- A blank line ends a gallery. Add `pw:solo` to an embed to keep it out: `![[photo.jpg|pw:solo]]`.
- Settings: most images per row, gap, corner radius and frame.

## Collages

Collages arrange your photos in a template layout. Your image files are never merged or changed, and the note stays plain markdown.

```markdown
> [!collage]
> ![[a.jpg]]
> ![[b.jpg]]
> ![[c.jpg]]
```

- `[!collage]` picks the layout that crops your images least. `[!collage-3b]` names a layout.
- 49 layouts for 2 to 9 images, including layouts with a panorama across the middle, top or bottom, and bands of wide rows around a row of smaller pictures.
- A collage holds up to 9 images. Any extra are shown as a gallery straight after it.
- Collages suit pictures of one orientation, or a panorama with landscapes. Auto reshapes the collage so they are barely cropped. A mix of portrait and landscape pictures is best as a gallery: a collage crops them unless their order happens to match a layout.
- A layout's name, such as `3b`, never changes once released, so a note that names one keeps its layout.

<details>
<summary>All layouts</summary>
<p>The numbers show which picture goes where, in the order they appear in the note.</p>
<img src="https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/layouts-2.svg" width="400" alt="Collage layouts for 2 images">
<img src="https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/layouts-3.svg" width="400" alt="Collage layouts for 3 images">
<img src="https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/layouts-4.svg" width="400" alt="Collage layouts for 4 images">
<img src="https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/layouts-5.svg" width="400" alt="Collage layouts for 5 images">
<img src="https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/layouts-6.svg" width="400" alt="Collage layouts for 6 images">
<img src="https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/layouts-7.svg" width="400" alt="Collage layouts for 7 images">
<img src="https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/layouts-8.svg" width="400" alt="Collage layouts for 8 images">
<img src="https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/layouts-9.svg" width="400" alt="Collage layouts for 9 images">
</details>

<!-- TODO media: template picker (S3). -->

## Edit visually (Live Preview)

Hover a gallery or collage and use the toolbar to open the editor. With the keyboard, put the cursor in the block and run **Edit the gallery or collage at the cursor**. **Insert gallery** and **Insert collage** open the same editor on a new block, and the note does not change until you press **Insert**.

- Drag to swap or reorder; replace, remove or add images.
- Set a focus point so crops keep the subject in view (`pw:focus=x,y`).
- Add captions. They show in the lightbox, and can also show on or under the pictures in the note (see Captions).
- Change layout, or convert between gallery and collage.

### Where a new block goes

**Insert gallery** and **Insert collage** put the new block at the cursor, with blank lines to keep it apart from the text around it. They never cut something in two:

| If the cursor is in | The new block goes |
| --- | --- |
| a collage, callout or quote | after the whole block |
| a table | after the table |
| an image link | at the end of that line |
| a code block | after it (before it, if it is never closed) |
| the note's properties (frontmatter) | after them |

If you select image embeds first, they fill the new block. Those you keep move into it when you press **Insert**; other selected text and images stay in the note.

<!-- TODO media: editor GIF (G3), screenshots S4 and S5. -->

## Text beside a picture

Add `pw:float=left` or `pw:float=right` to a single picture and the text after it wraps beside it, as in a magazine. Nothing floats unless you ask.

```markdown
![[harbour.jpg|The harbour at dawn|pw:float=right,40]]
We walked down to the harbour before breakfast. This text wraps to the left of the picture.
```

- The number after the comma is the picture's share of the column, from 20 to 60 percent. Without it (`pw:float=right`), the default from Settings applies (40%).
- The wrap ends at the next heading, gallery, collage, ordinary picture, table, code block, quote, callout or rule.
- Where fewer than about sixteen characters of text would fit beside it, on a phone or in a narrow pane, the picture shows as an ordinary picture instead.
- Text wraps in Reading view and in print. Live Preview shows the picture at its width and side, with the text below it.
- Pictures in lists, tables, callouts and collages, and pictures wrapped in a link, do not float.
- In Live Preview, hover a picture for **Left**, **Centre**, **Right** and **None** buttons, next to Obsidian's own. With the keyboard, put the cursor on the picture and run **Float the picture at the cursor left** (or right), **Centre the picture at the cursor**, or **Stop floating or centring the picture at the cursor**. Settings can hide the buttons.

## Centred pictures

Many themes put a picture that is narrower than the page against the left edge. Add `pw:center` to centre one picture, or use the **Centre** button.

```markdown
![[lioness.jpg|The lioness|pw:center|300]]
```

- The picture keeps its size. Put `pw:center` before a size such as `|300`: Obsidian only reads the size when it comes last. The button does this for you.
- Text after the picture starts on the line below it.
- It works in Reading view, Live Preview and print, for the same pictures that can float. A picture with `pw:float` as well floats instead.

## Tall pictures

Turn on **Limit the height of single pictures** in Settings, Patchwork, and a single picture is shown no taller than the maximum height you choose (500 pixels by default), keeping its shape, so a portrait is not a tower that pushes your text off the screen.

- Nothing is written to your notes. Change the height and every open note follows at once.
- A picture you have given a size (`![[photo.jpg|300]]`) is shown at that size, as are pictures sized by other plugins.
- Galleries, collages and floated pictures are not affected, nor are notes with `patchwork: false`. A centred picture is limited too, and stays centred.

## Gaps, corners, frames and height

Use the gear on a block, or Settings, Patchwork. With the keyboard, put the cursor in the block and run **Show the settings of the gallery or collage at the cursor**.

- Plugin-wide defaults apply to every gallery and collage.
- A frame keeps pictures with similar edges apart: None, Hairline or Thick, in Auto, White, Black, Grey or Accent. It takes no space, so layouts do not move.
- A collage can override them in its header, for example `> [!collage-3d|pw:gap=2 pw:radius=12 pw:height=1.2 pw:frame=thick pw:frame-color=white]`. "Reset to plugin defaults" in its gear clears the overrides.
- A gallery's gear sets the gap, corner radius, row height and frame for every gallery in that note. They are saved as properties (`patchwork-gap`, `patchwork-radius`, `patchwork-row-height`, `patchwork-frame`, `patchwork-frame-color`); "Reset to plugin defaults" removes them. Settings for every gallery, including most images per row, are in Settings, Patchwork.

<!-- TODO media: GIFs G4 and G5, screenshots S6 and S7. -->

## Captions

Write a caption after the pipe: `![[a.jpg|Lunch in Havana]]`. It always shows in the lightbox. In Settings, Patchwork, choose whether captions also show in the note:

- Galleries: Lightbox only, Underneath the pictures, or Overlaid on the pictures. A gallery's gear sets this for every gallery in its note (the property `patchwork-captions`).
- Collages: Lightbox only, or Overlaid. A collage's gear, or the editor, sets its own (`pw:captions=overlay` in its header).
- Overlaid captions use the lightbox caption's font, background and colours, at their own size, and stop at two lines. Captions underneath are one line, and each row keeps its pictures lined up. Small collage cells show no caption.

## Lightbox

Click an image to open it. Left and right arrows (or swipe) move through the same gallery or collage, scroll or pinch zooms, and Escape closes.

With the keyboard: in Reading view, Tab to a picture and press Enter. In Live Preview, put the cursor in the block and run **Show the gallery or collage at the cursor in the image viewer**.

## Parameters

| Parameter | Meaning |
|---|---|
| `pw:focus=x,y` | Point of the image (0 to 100 percent) to keep in view when cropped |
| `pw:crop=16:9` | Give this image a fixed shape in a gallery (the editor's Shape menu sets it) |
| `pw:solo` | Never include this image in a gallery |
| `pw:center` | Centre this picture in the column at its own size |
| `pw:float=right,40` | Float this picture to the `left` or `right` and wrap the text beside it; the optional number is its width in percent of the column (20 to 60) |

## Without the plugin

Galleries are plain consecutive images, collages are normal callouts and floated pictures are ordinary pictures, so nothing is lost if you disable or uninstall Patchwork.

## Known limits

- Not applied inside tables.
- In Live Preview, only top-level paragraphs become galleries.
- Images wrapped in links are left alone.
- Turn Patchwork off for one note with `patchwork: false` in its properties.

## Install

Search for **Patchwork** under Settings, Community plugins. To install by hand, copy `main.js`, `manifest.json` and `styles.css` from the latest release into `.obsidian/plugins/pthwk/`.

## Licence

MIT
