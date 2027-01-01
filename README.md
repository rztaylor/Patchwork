# Patchwork

![Patchwork in Obsidian, in six short clips: pictures dragged into a gallery, a collage built from pictures picked in the editor, a picture cropped with text wrapped round it, a collage restyled, a picture opened full size, and the note shown as plain markdown](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/hero.webp)

Patchwork arranges the pictures in your notes into galleries and collages that fit each picture's shape and crop as little as possible. It's made for notes full of pictures: travel journals, recipes, project logs, how-to guides thick with screenshots.

Put pictures on consecutive lines and they become a tidy gallery; wrap them in a callout and they become a collage. A picture on its own can float beside your text, sit centred at its own size, be cropped to a shape, or be kept from towering over the page. Drag a picture to move it, into a gallery or onto a collage. Click a picture in a gallery or collage to see it full size, open the visual editor to arrange a block, and print or export to PDF without a picture split across two pages.

> 🎉 **Fresh in 1.3.** Text now wraps beside a floated picture while you write, not only when you read. Adding pictures is quicker too: the new **Insert images** command shows thumbnails of the pictures in your vault, so you can type part of a file name, click the ones you want, or bring in new ones from your device. Patchwork has also been updated for Obsidian 1.16.

To install Patchwork, click the button below, then **Add to Obsidian** on the page it opens. Obsidian shows the plugin, ready to install and enable.

[![Add to Obsidian](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/add-to-obsidian.svg)](https://community.obsidian.md/plugins/patchwork)

You can also find it from inside Obsidian: open *Settings*, *Community plugins*, and search for **Patchwork**. To install by hand instead, see [Manual install](https://github.com/rztaylor/Patchwork#manual-install) near the end.

## No syntax to learn

Put images on consecutive lines and they become a gallery. Write some text after the pipe and it becomes the caption. That's all there is to it.

![Three image embeds on consecutive lines, and the gallery of three canal photos they become, each with its caption on a band across the bottom of the picture](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/markdown-to-gallery.jpg)

Patchwork doesn't invent any markdown of its own. It takes the images and callouts you already write and works out the rest: how wide each picture should be, which pictures share a row, and which collage layout crops them least. The few choices you make yourself, such as floating a picture beside your text or the part of a photo to keep in view, are saved where Obsidian already looks: in the image link, the collage's title line or the note's properties.

So your notes never depend on Patchwork. Turn it off, or open a note on a device without it, and every picture is still there, in order, with nothing to clean up.

## Galleries

Every row runs from edge to edge, the last one included. Rows follow the shapes of your pictures, so portraits and landscapes sit together without awkward gaps, and they reflow as the window changes size. Leave a blank line to start a new gallery.

![A gallery of six wildlife photos in two justified rows](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/gallery.jpg)

## Collages

Wrap your pictures in a `[!collage]` callout and Patchwork picks the layout, and the shape, that crops them least. If you have a layout in mind, choose from 49 of them for 2 to 9 pictures, panoramas and bands included. Your image files are never changed.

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

Open the editor from a gallery or collage to arrange it by hand. Drag pictures to swap or reorder them, try another layout, choose which part of a photo stays in view, write captions, add pictures from your vault or your device, or switch between gallery and collage. Each change is written to the note as plain markdown, and each one can be undone on its own.

![The editor open on a collage: the collage's pictures on the left, with layouts, height, captions and the vault's images on the right](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/editor.jpg)

## Drag pictures where you want them

In Live Preview every picture has a four-way arrow. Drag by it to move a picture anywhere in the note, and a line shows where it will land. Drop it into a gap in a gallery to add it there, drag a gallery picture to reorder it or take it out, or drop a picture on a collage to add it in the editor. Each move is plain markdown and one undo step, and a gallery stays laid out while you write around it.

![A photo of a river dragged over a gallery of three: the photo is dimmed in its old place, and an upright line between the first two gallery pictures shows where it will join](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/drag.jpg)

## Single pictures

A picture on its own can float left or right, with your text wrapping beside it as in a magazine, while you write as well as when you read. On a narrow screen it settles back into an ordinary picture.

![A travel note being written in the editor: the text wraps beside a photo of a round moon gate, and the cursor stands after the last words typed, still showing their bold marks](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/text-beside-picture.jpg)

A picture can also sit centred at its own size, be cropped to a shape such as a square, and show its caption under or over it. **Edit picture…** in the picture's menu opens it in a dialog, where you drag a frame to choose the part that stays in view and set its alignment, width and caption.

![The Picture dialog on a photo of a moon gate: a square crop frame on the picture, beside its alignment, width, shape, caption and Replace](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/picture-dialog.jpg)

And if you turn on the height limit in Settings, tall portraits no longer fill the whole screen.

## Make it yours

Choose the gap, corners and frame you like in Settings, and every gallery and collage follows. When one collage, or the galleries in one note, need something different, the **Settings** button on the block changes just those, and the choice is saved in the note itself.

![The settings popover on a collage with a thick frame, showing gap, corner radius, height, frame, frame colour and captions](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/settings-popover.jpg)

## Captions

Captions always show in the lightbox. In the note they can sit under the pictures, as below, or over them, as in the canal gallery shown earlier. Captions over a picture can sit on a band, in a pill, or on the photo itself with a soft shadow.

![A row of three wildlife photos with a caption under each](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/captions.jpg)

## Lightbox

Click any picture in a gallery or collage to see it full size, with its caption. Use the arrow keys or swipe to move through the block, and scroll or pinch to zoom.

![A photo of a hornbill shown full size over the dimmed note, with its caption on a band, arrows and a 5 of 6 counter](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/lightbox.jpg)

## Works without the plugin

Because Patchwork only ever writes ordinary markdown, turning it off loses nothing. Here is the same part of a note with Patchwork on and with it turned off. Without it, the collage is an ordinary callout that still holds all three pictures, shown one under another (even though the screenshot shows only the first). Plainer, but complete.

![The same section of a note side by side. With Patchwork on, three photos of arches form a collage. With it off, the collage is an ordinary callout titled Collage, with its pictures stacked one under another](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/without-plugin.jpg)

## Narrow panes

In a sidebar, a split pane or a small window, rows hold fewer pictures so they never shrink to slivers, and collages keep their layout.

<img src="https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/narrow-screen.jpg" width="320" alt="The note in a narrow pane: the end of a collage of arches, then a heading and a gallery with two pictures per row">

## Quick start

The quickest way in is the command palette. Run **Patchwork: Insert images**, pick from thumbnails of the pictures in your vault or add some from your device, and press the **Insert** button. One picture goes in on its own; two or more go in as a gallery. **Patchwork: Insert collage** makes a collage instead.

![Adding pictures with Insert images: three safari pictures chosen from the thumbnails on the right, and the Insert gallery button at the bottom](https://raw.githubusercontent.com/rztaylor/Patchwork/main/docs/media/guide/insert.jpg)

From there, everything is a hover away in Live Preview:

- Hover a gallery or collage to show its toolbar. **Edit layout** opens the visual editor, **Edit source** takes you to its markdown, and **Settings** adjusts its gap, corners, frame and captions.
- Hover a single picture for its four-way arrow, to drag it, and the Patchwork button, whose menu floats or centres it, sets its width and opens the Picture dialog.
- Right-click any picture for the **Patchwork** menu: split or join galleries, open the editor, or remove the picture from its gallery or collage.
- Click a picture in a gallery or collage to open it in the lightbox.

If you'd rather type, put two or more images on consecutive lines, with no blank line between them, to make a gallery:

```markdown
![[photo-01.jpg]]
![[photo-02.jpg]]
![[photo-03.jpg]]
```

For a collage, put `> [!collage]` above them and `> ` at the start of each line:

```markdown
> [!collage]
> ![[photo-01.jpg]]
> ![[photo-02.jpg]]
> ![[photo-03.jpg]]
```

The [user guide](https://github.com/rztaylor/Patchwork/blob/main/docs/user/Guide.md) covers everything else: every setting, command and parameter, where a new block goes, captions, printing and keyboard use.

## Syntax

Captions and parameters go after a pipe in an image link, like this: `![[harbour.jpg|The harbour at dawn|pw:float=right,40]]`.

| Write                                     | To                                                            |
| ----------------------------------------- | ------------------------------------------------------------- |
| Images on consecutive lines               | Make a gallery                                                |
| `> [!collage]` above images               | Make a collage with the best layout                           |
| `> [!collage-3b]`                         | Choose layout `3b`                                            |
| Text after the pipe in an embed           | Add a caption                                                 |
| `pw:focus=30,20`                          | Keep that point in view when the picture is cropped           |
| `pw:crop=16:9`                            | Give a picture a fixed shape                                  |
| `pw:solo`                                 | Keep a picture out of a gallery                               |
| `pw:float=right,40`                       | Float a picture left or right, at a width of 20 to 60 percent |
| `pw:captions`                             | Show a single picture's caption in the note                   |
| `pw:center`                               | Centre a picture at its own size                              |
| `patchwork: false` in a note's properties | Turn Patchwork off in that note                               |

## Known limits

- Desktop only for now. Phones and tablets follow in a later release, once Patchwork has been checked on real devices.
- Galleries aren't laid out inside tables.
- In Live Preview, only top-level paragraphs become galleries.
- Images wrapped in links are left as they are.

## Manual install

Copy `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/rztaylor/Patchwork/releases/latest) into `.obsidian/plugins/patchwork/` in your vault, then reload Obsidian and enable Patchwork under Settings, Community plugins.

## Licence

MIT
