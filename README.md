# Patchwork

Patchwork is for notes full of pictures: travel journals, recipes, project logs, how-to guides thick with screenshots. It gives them a magazine layout with very little effort.

Pictures on consecutive lines become a tidy gallery, and a callout becomes a collage. A single picture can float beside your text, sit centred at its own size, or be kept from towering over the page in portrait. Click any picture to see it full size, open the visual editor to arrange a block by dragging, and print or export to PDF without a picture cut in half at a page edge.

![A travel note in Obsidian: a heading, a line of text and a gallery of eight photos in two rows that fill the page](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/hero.jpg)

**Install:** search for **Patchwork** in Settings, Community plugins, then install and enable it. To install by hand, copy `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/rztaylor/Patchwork/releases/latest) into `.obsidian/plugins/pthwk/` in your vault.

## No syntax to learn

Put images on consecutive lines and they become a gallery, and text after the pipe becomes a picture's caption. That is all.

Patchwork doesn't invent new markdown. A gallery is images on consecutive lines and a collage is an ordinary callout. From those, Patchwork works out how wide each picture should be, which pictures share a row, and which collage layout crops them least. The few choices you make yourself, such as floating a picture beside your text or the part of a photo to keep in view, are saved where Obsidian already looks: in the image link, the collage's title line or the note's properties. So your notes never depend on Patchwork. Turn it off, or open a note on a device without it, and every picture is still there, in order, with nothing to clean up.

![Three image embeds on consecutive lines, and the gallery of three canal photos they become, each with its caption on a band across the bottom of the picture](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/markdown-to-gallery.jpg)

## Galleries

Every row runs from edge to edge, the last one too. Rows follow your pictures' shapes, so portraits and landscapes share a row without awkward gaps, and they reflow as the window changes. A blank line ends a gallery.

![A gallery of six wildlife photos in two justified rows](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/gallery.jpg)

## Collages

Wrap pictures in a `[!collage]` callout and Patchwork picks the layout, and the shape, that crops them least. Or name one of 49 layouts for 2 to 9 pictures, including panoramas and bands. Your image files are never changed.

![A collage callout in markdown, and the collage it becomes: two pictures, a panorama, then two more](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/markdown-to-collage.jpg)

<details>
<summary>All 49 layouts</summary>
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

## Edit visually

Drag pictures to swap or reorder them, change the layout, choose which part of a photo stays in view, add captions, pick from your vault or your device, and switch between gallery and collage. Every change is written to the note as plain markdown, one undo step at a time.

![The editor open on a collage: the collage's pictures on the left, with layouts, height, captions and the vault's images on the right](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/editor.jpg)

## Text beside a picture

Float a single picture left or right and let the text wrap beside it, as in a magazine. On a narrow screen it becomes an ordinary picture again.

![A paragraph of travel writing wrapping beside a photo of a round moon gate](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/text-beside-picture.jpg)

You can also centre a picture at its own size, or keep tall portraits from filling the screen.

## Make it yours

Set the gap, corners, frame and row height for every gallery and collage, then change them for one collage or one note from its gear. Those choices are saved in the note itself.

![The settings popover on a collage with a thick frame, showing gap, corner radius, height, frame, frame colour and captions](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/settings-popover.jpg)

Captions always show in the lightbox. In the note they can sit under the pictures, as below, or over them, as in the canal gallery shown earlier. Captions over a picture can sit on a band, in a pill, or on the photo itself with a soft shadow.

![A row of three wildlife photos with a caption under each](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/captions.jpg)

## Lightbox

Click any picture in a gallery or collage to see it full size, with its caption. Arrow keys or a swipe move through the block; scroll or pinch to zoom.

![A photo of a hornbill shown full size over the dimmed note, with its caption on a band, arrows and a 5 of 6 counter](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/lightbox.jpg)

## Works without the plugin

A gallery is just images on consecutive lines, and a collage is a normal callout. Here is the same part of a note with Patchwork on and with it turned off. Without it, the collage is an ordinary callout that still holds all three pictures, shown one under another (even though the screenshot shows only the first). Plainer, but complete.

![The same section of a note side by side. With Patchwork on, three photos of arches form a collage. With it off, the collage is an ordinary callout titled Collage, with its pictures stacked one under another](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/without-plugin.jpg)

## On phones and narrow panes

Patchwork is not desktop only. On a narrow screen, rows hold fewer pictures so they never shrink to slivers, and collages keep their layout.

<img src="https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/narrow-screen.jpg" width="320" alt="The note at phone width: the end of a collage of arches, then a heading and a gallery with two pictures per row">

## Quick start

Most people lay out pictures with Patchwork's controls in Live Preview. You can also write the markdown yourself.

**Use the controls.**

- Run **Patchwork: Insert gallery** or **Patchwork: Insert collage** from the command palette, add your pictures, and press **Insert**.
- Hover a gallery or collage for its toolbar: **Edit layout** opens the visual editor, **Edit source** puts the cursor in its markdown, and **Settings** sets its gaps, corners, frame and captions.
- Hover a single picture for **Left**, **Centre**, **Right** and **None**, to float it beside your text or centre it.
- Click any picture to open the lightbox.

**Or write markdown.** Put two or more images on consecutive lines, with no blank line between them, and they become a gallery:

```markdown
![[photo-01.jpg]]
![[photo-02.jpg]]
![[photo-03.jpg]]
```

Put `> [!collage]` above them, and `> ` before each one, to make a collage:

```markdown
> [!collage]
> ![[photo-01.jpg]]
> ![[photo-02.jpg]]
> ![[photo-03.jpg]]
```

The [user guide](https://github.com/rztaylor/Patchwork/blob/main/docs/user/Guide.md) covers the rest: every setting, command and parameter, where a new block goes, captions, printing and keyboard use.

## Syntax

| Write | To |
| --- | --- |
| Images on consecutive lines | Make a gallery |
| `> [!collage]` above images | Make a collage with the best layout |
| `> [!collage-3b]` | Choose layout `3b` |
| Text after the pipe in an embed | Add a caption |
| `pw:focus=30,20` | Keep that point in view when the picture is cropped |
| `pw:crop=16:9` | Give a gallery picture a fixed shape |
| `pw:solo` | Keep a picture out of a gallery |
| `pw:float=right,40` | Float a picture left or right, at a width of 20 to 60 percent |
| `pw:center` | Centre a picture at its own size |
| `patchwork: false` in a note's properties | Turn Patchwork off in that note |

Captions and parameters go after a pipe in the image embed: `![[harbour.jpg|The harbour at dawn|pw:float=right,40]]`.

## Known limits

- Galleries are not applied inside tables.
- In Live Preview, only top-level paragraphs become galleries, and text does not wrap beside a floated picture (it does in Reading view and in print).
- Images wrapped in links are left alone.

## Learn more

The [user guide](https://github.com/rztaylor/Patchwork/blob/main/docs/user/Guide.md) covers every setting, command and parameter: the editor, where a new block goes, captions, frames, printing and keyboard use.

## Licence

MIT
