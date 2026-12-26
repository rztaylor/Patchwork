# Patchwork: specification

Plugin name: **Patchwork**. Plugin id: `patchwork`. Caption-parameter prefix: `pw:`. Licence: **MIT**.

Name check (2026-12-07): no entry containing "patchwork" or "collage" in the id or name exists in the Obsidian community plugin list (11,355 plugins) or in the deprecations list. Re-check on release day.

## 1. Purpose

Let a note include images that add context or liven it up, laid out well, without making a gallery note. Two features in one small plugin, plus one opt-in extra:

1. **Auto-gallery.** Consecutive image lines in ordinary Markdown are laid out automatically as tidy, equal-height rows that fill the display width.
2. **Collage.** An explicit block that places 2 to 9 images into a preset template (like a collage app), with a lightbox, drag to swap, and later adjustable dividers.
3. **Floated picture**. A single picture the author marks floats to the left or right and the text beside it wraps, as in a magazine. Never automatic.

All of them must degrade gracefully to plain Markdown, display well on mobile (from version 1.1, section 9), and stay lightweight.

## 2. Goals and non-goals

Goals
- Notes remain 100% standard Markdown. Disable the plugin and every note still shows its images (stacked is acceptable).
- Never rewrite image links or store pixel sizes. Layout intent is stored only as block type or caption parameters.
- Works in Reading view and Live Preview on desktop. Mobile follows in 1.1 (section 9); there, display quality matters more than mobile editing.
- No runtime dependencies. Small bundle. There is no line-count budget; keep the code readable and the modules small.
- Click any image to see it alone full size (lightbox).

Non-goals
- No gallery notes, vault-wide galleries, or masonry browsing.
- No automatic text flow. Text wraps only beside a single picture the author floats (`pw:float`, 5.6). Galleries and collages are always full-width blocks and never float: a collage small enough to wrap text beside it has pictures too small to enjoy (decided 2026-12-05, PAT-63).
- No image editing, uploading, or remote images beyond what Obsidian already embeds.
- No Notion-style cover or icon. That is a separate plugin.

## 3. Decisions already made

- Any run of 2 or more image embeds on consecutive lines, with nothing else in the paragraph, becomes an auto-gallery without needing a marker. A blank line between them prevents it. Single images are untouched unless the author floats or centres one (`pw:float`, `pw:center`) or turns on the height limit for single pictures (5.7), which only changes how they are drawn.
- Collage uses a callout block (`collage` callout type), because it is an explicit layout choice.
- Per-image parameters go after a pipe in the embed (`pw:focus=30,20`, `pw:solo`), never altering the link.
- Collage cells crop to fit (`object-fit: cover`) with an optional focal point. Auto-gallery rows are justified and do not crop unless `pw:crop` is given. Text flows only around a floated single picture, never around a gallery or collage.
- Clicking any image opens a lightbox showing it alone.
- Auto-gallery rows always fill the width edge to edge (both the left and right edges line up on every row, including the last).
- Build fresh. Borrow ideas from AutoGallery, Figure Layouts and similar plugins but do not copy their code (AutoGallery is GPL-3.0).
- Name Patchwork, id `patchwork`, prefix `pw:`, MIT licence.
- Milestone order: scaffold, then the Live Preview spike with a go/no-go report, then the remaining milestones.

## 4. Syntax

### 4.1 Auto-gallery (no marker)

Two or more image embeds on consecutive lines, with no blank line between them, and nothing else in that paragraph, form one gallery. A single blank line ends the gallery and also acts as the opt-out. A lone image is untouched.

```markdown
![[photo-01.jpg]]
![[photo-02.jpg]]
![[photo-03.jpg]]
```

Both `![[wikilink]]` and `![alt](path)` embeds count. Images on the same line, with spaces between them or none (`![[a.jpg]]![[b.jpg]]`), count too: the setting "Also images on one line" is on by default (PAT-132), and settings saved before 1.1 are switched on once (they carry no `settingsVersion`; the plugin saves version 2). With it off, a line holding several images stays as Obsidian draws it and splits the gallery around it, as a `pw:solo` picture does; it never stops the other lines of its paragraph from forming galleries. Under Obsidian's strict line breaks Reading view cannot tell lines apart, so there the setting has no effect.

Does not trigger when the paragraph contains any non-image text.

Where it applies:
- Reading view: any image-only paragraph, including inside list items and non-collage callouts. Not inside tables.
- Live Preview v1: top-level paragraphs only.
- Images wrapped in a link (`[![[x.jpg]]](url)`) are left alone entirely: no layout, no lightbox.

### 4.2 Collage (explicit callout)

```markdown
> [!collage]            auto-picks the best template for these images
> ![[a.jpg]]
> ![[b.jpg]]
> ![[c.jpg]]

> [!collage-3b]         explicit template id
> ![[a.jpg]]
> ![[b.jpg]]
> ![[c.jpg]]
```

Rules
- Images fill template cells in source order.
- Inside a collage, blank `>` lines do not split it. Every embed in the callout counts.
- If the image count differs from the template's count, show the images in order using the nearest-fit template and never drop images from the note. A collage holds at most 9 images: any after the ninth are shown as a gallery straight after the collage, so nothing is hidden. The editor can split a collage: select any image except the first and "Split here" moves it and the ones after it into a new collage below (a part may be a single image, or more than 9). To join two collages, delete the blank line between them and the second one's header line. A single image is not a collage.
- On a mismatch, show a small non-blocking badge on the block in Live Preview. Show nothing in Reading view.
- Callout fold markers and titles are ignored. The callout chrome (border, icon, title) is hidden by the plugin.

### 4.3 Per-image parameters (caption parameters)

Parameters go after a pipe in the embed, never altering the link. Unknown plain text is the caption. A bare number is Obsidian's width and is ignored inside galleries.

```markdown
![[b.jpg|Caption text|pw:focus=30,20]]
![[c.jpg|pw:solo]]
```

| Param | Meaning |
|---|---|
| `pw:focus=x,y` | Focal point: the point of the image (percentages, 0 to 100) that should stay in view when a cell crops it. For each cell the renderer works out the crop position that centres that point as far as the crop allows (from the image and cell shapes), so the subject stays framed when the template, the image count or the window changes. Default 50,50. Only visible where the cell crops (collages, or `pw:crop`). Set by dragging the image in the editor, which stores the point at the centre of the frame. |
| `pw:crop=16:9` | Give this image a fixed shape (width:height). In auto-gallery rows its cell takes that shape: the image covers the cell, framed by its focal point, and the row is laid out with that shape. On a single picture the picture itself is shown at that shape, framed the same way (5.10). Ignored in collages, where the template sets each cell's shape. The editor's Shape menu sets it; any other ratio can be written by hand. The lightbox, which opens gallery pictures only, still shows the whole picture. |
| `pw:caption=2024` | A caption that is only a number, which would otherwise be read as a width. The editor writes it. |
| `pw:solo` | Image is never part of an auto-gallery. Rendered normally. |
| `pw:float=left,40` | Float this single picture to the left or right (`left`, `right`); the text after it wraps beside it (5.6). The optional number after the comma is its width in percent of the column, clamped to 20 to 60; without it the plugin's default float width applies (6.5), and a width that is not a number is ignored. Like `pw:solo`, the picture is never part of an auto-gallery. Ignored inside collages, lists, tables and callouts, and on pictures wrapped in a link. Any side other than `left` or `right` is ignored, with its width. A bare number (Obsidian's pixel width) is ignored on a floated picture. |
| `pw:captions` | Show this single picture's caption in the note, underneath or overlaid as the Single picture captions setting says (5.9). Ignored in galleries and collages, whose own setting decides. |
| `pw:center` | Centre this single picture in the column (5.8). Like `pw:solo`, the picture is never part of an auto-gallery. Ignored where `pw:float` is ignored, and while the picture also has `pw:float`, which wins. Written before a size (`![[a.jpg|pw:center|300]]`), because Obsidian reads a size only from the last part after a pipe. |
| `pw:span=2` | Reserved for Collage v2 (spanning more than one cell in free-form templates); ignored today, like any unknown `pw:` setting. |

The caption always shows in the lightbox. Galleries and collages can also show it in the note, on or under the pictures (5.9). Without the plugin, the text after the pipe becomes alt text or a caption. That is harmless.

Obsidian places the text after the pipe in the rendered `<img>` alt attribute, so in Reading view parameters are parsed from the alt text.

A link's subpath (`#…` after the file name) belongs to Obsidian: Patchwork ignores it when finding the file and keeps it as written in every edit. From Obsidian 1.16 the subpath `#invert` (`![[diagram.png#invert]]`) inverts the picture in dark mode. Obsidian's own rule covers the embeds it draws (Reading view, collages, single pictures); the pictures Patchwork draws itself (a Live Preview gallery, the editor dialog, the Picture dialog and the lightbox) get the same filter, in dark mode and only on Obsidian 1.16 or later (PAT-210).

## 5. Layout engine

### 5.1 Auto-gallery rows

- Justified, equal-height rows that fill the container width. **Every row, including the last, spans from the left edge to the right edge**, except a row held at the height cap that could only do so by cropping a lot (below). Row height derives from the images' aspect ratios so each row exactly fills the width.
- Settings: maximum images per row (default 4), gap (default 8px), corner radius (default 8px), the same defaults as collages (5.4). Row height (PAT-82): the height rows aim for, 120 to 480px in steps of 20, default 240px; a note can set its own (6.5). It is a target, not an exact size: each row still fills the width, so its real height follows from the images' aspect ratios, and no row is taller than the cap of 1.6 times the target (384px at the default). The cap is not a setting of its own: it follows the row height.
- Row breaks are chosen (in image order) to keep every row's natural height close to the target, rather than only balancing counts. Rows shorter than about 0.55 times the target pay a penalty, so narrow containers end up with fewer images per row (down to one), and a lone image is avoided where a slightly shorter row is possible. Equal images still split 5 as 3+2 and 7 as 4+3, larger row first.
- Two images: a single row, taller than the target height (subject to the cap).
- Height cap (1.6 times the target; 384px at the default 240px): if a row would be taller, it stays at the cap and its cells are widened past the pictures' own widths, in proportion, until the row fills the width, cropping the pictures (`object-fit: cover`). The widening stops where a picture would lose more than 10% of its height (`MAX_ROW_CROP`, PAT-193, the owner's choice). A row that is still short, typically one or two pictures on a wide page, is narrower than the container and centred; print keeps it at the same share of the page width (`--patchwork-fill`). Rows that fit under the cap always fill the width, and no row is ever left-aligned.
- Aspect ratios are read from the loaded images. Before load, reserve space using a default ratio, then relayout without jumping (use `ResizeObserver` and `load` events; debounce).
- Rows reflow on resize. On narrow widths (mobile portrait), reduce images per row so row height does not collapse (two landscapes stack; two portraits stay side by side).

### 5.2 Collage templates

Templates are plain data (JSON), one per layout. Rendering is CSS Grid, drawn as a column of bands: the template is split at every horizontal grid line that no picture spans, and each band is a grid of its rows. On screen the bands add up to exactly the one grid of the template; in print a page may break between them (5.5).

```json
{
  "id": "3b",
  "count": 3,
  "name": "One large, two small",
  "aspect": "3/2",
  "columns": "2fr 1fr",
  "rows": "1fr 1fr",
  "areas": ["a b", "a c"]
}
```

- `areas` is a `grid-template-areas` description. Letters a to i map to images 1 to 9 in order.
- The block is rendered at the full available width with the fixed `aspect` ratio. Each cell uses `object-fit: cover` with the image's focus point.
- The built-in set is 49 templates, 5 to 7 for each count from 2 to 9 (settled 2026-12-04, PAT-18): grids, one large plus small, two or three large plus small, and:
  - panorama layouts, one full-width cell above, below or between rows: 2e, 3f, 4e, 4f, 5g, 7g;
  - band layouts, a row of smaller cells between two rows of two: 7f (2-3-2), 8f (2-4-2), 9f (2-5-2);
  - 3g portrait, landscape, portrait.
- Rows of different counts get row heights that give every cell the same shape (5a, 5b, 7a, 7c, 8c, 8e, 9c, 9e), so pictures of one shape fill them without cropping once Auto fits the overall shape.
- Pictures of one orientation, or a panorama with landscapes, fit with little or no crop: Auto reshapes the collage. Mixed portraits and landscapes crop whatever the layout, because the order of the pictures decides the fit; the user guide points them to galleries. Names carry no orientation for the same reason.
- Template names are `<count><letter>`. A released name is never renamed, removed or reused for a different layout, because notes store it; a new layout takes the next free letter for its count. `test/templates.test.ts` holds the released list.
- `scripts/contact-sheet.mjs` generates, from `src/templates/default.json`, the review page `docs/dev/specs/template-contact-sheet.html` and one square sheet per count, `docs/media/layouts-2.svg` to `layouts-9.svg`, shown in the README. Rerun it whenever the set changes.
- Layouts are built in only. Invalid entries in the built-in file are dropped with a console warning, never crash.
- Template ids are the callout type: `[!collage-3b]`. A plain `[!collage]` means auto.

### 5.3 Auto template selection

For `[!collage]` and optionally for auto-gallery grouping:
1. Take the N images' aspect ratios.
2. For each template with count N, compute the expected crop loss for each image if assigned to its cell in order.
3. Choose the template with the least total crop loss; tie-break by a stable preference order.
4. Optionally (setting) allow reordering images to minimise crop loss. Default off, because source order is the user's intent.
5. Auto also chooses the collage's overall shape (width / height, between 0.6 and 2.4) that crops these images least in the chosen template, with a mild preference for moderate shapes between equal crops. For example three 3:2 pictures get "one large, two small" at 1:1, where every cell is exactly 3:2 and nothing is cropped, instead of the template's designed 4:3, whose 2:1 cells would cut 25% off each picture. An explicit template (`[!collage-3d]`) keeps its designed shape, unless its header carries one (`pw:aspect`, written when the editor locks an Auto collage or by "Fit to pictures", 6.3). The page and the editor dialog use the same function, so the preview always matches the page.
6. Cache the result per block until the images or count change. Showing a collage never rewrites the note.
7. Swapping or replacing an image in the editor must not rearrange an Auto collage: in the same undo step the editor writes the template and shape being shown into the header (`[!collage-3b|pw:aspect=1.2]`). Adding or removing an image, or choosing Auto, returns to Auto; choosing a layout tile uses its designed shape. Not applied past nine images.

### 5.4 Styling

- Theme-friendly: use Obsidian CSS variables. Gap and rounded corners are settings, separate for galleries and collages, each defaulting to 8px, so a collage and a gallery look alike, and pictures past a collage's ninth continue at the collage's spacing.
- **Frame** (PAT-73). A frame drawn just inside each picture's edge in galleries and collages, so pictures whose edges are close in tone to the page or to each other do not run together, which a wider gap does not fix. Styles: None (default), Hairline (1px) and Thick (4px, with a fine edge line outside it so a white frame still shows on a white page). Colours from a fixed selection, each tuned for the light and the dark theme: Auto (a light line in dark themes, a dark line in light themes), White (like a photo print), Black (like a gallery mount), Grey, and Accent (Obsidian's accent colour). The frame is an inset shadow over the picture: it takes no layout space, so row heights, widths, gaps and collage shapes are the same with or without it, and it follows the corner radius. Galleries and collages have separate defaults; a collage can override both, and a note can set both for its galleries (6.5). Single, floated and centred pictures are not framed, and pictures past a collage's ninth follow the gallery frame, as they follow the gallery gap.
- Hide the callout chrome for `collage` types. Keep a clean fallback when the plugin is disabled (normal callout, stacked images).
- Respect `prefers-reduced-motion` for lightbox transitions.

### 5.5 Print and PDF export

Obsidian's Export to PDF prints Reading view. The promise is that no picture is ever cut by a page break; a block does not have to fit on one page (decided 2026-12-04, PAT-54).

- A gallery may continue on the next page between rows, never inside one.
- A collage may continue on the next page only at a line no picture spans (its band edges, 5.2): "three, two, three" can break after any row; "one large, five small" only below the large picture; a layout whose columns never line up (3b, 3c, 4b, 4d, 5c, 5f) prints whole.
- A block's lead-in stays with its first row: the heading or paragraph directly above it, and a heading directly above that paragraph. Other headings in the note are left to Obsidian.
- Blocks keep the shape they have on screen. Gallery rows are sized from the page width, since the export lays them out in a wider window.
- The toolbar and badges do not print. Captions underneath (5.9) print with their band.
- A floated picture (5.6) is decided again for the page width, by the same readable-line rule. The alignment control (6.6) does not print.

### 5.6 Floated pictures

Opt-in text wrap beside one picture (decided 2026-12-05, PAT-63). Nothing floats unless the author writes `pw:float` or picks a side with the alignment control (6.6).

```markdown
![[harbour.jpg|The harbour at dawn|pw:float=right,40]]
We walked down to the harbour before breakfast. The text of this paragraph,
and of the paragraphs after it, wraps to the left of the picture.
```

- **Which pictures.** A single image embed in a top-level paragraph of the note (in Live Preview, a top-level line). The picture may share its paragraph with text: the text after it wraps. Not inside collages, other callouts, lists or tables, and not when wrapped in a link: there `pw:float` is ignored. A floated picture is never part of an auto-gallery, as with `pw:solo`.
- **Width.** The number after the comma (`pw:float=right,40`), in percent of the column (20 to 60), else the default float width setting (40%). A percentage, not pixels, so the picture keeps its share of the column when the window or the page changes. Height follows the picture's own shape, or its crop's (`pw:crop`, 5.10).
- **Side and spacing.** Only the side the author wrote; there is no automatic or alternating side. A gap of about one line separates the picture from the text beside it and below it. Theme-friendly rounded corners use the gallery corner radius.
- **Where the wrap ends.** Text wraps until the next heading, gallery, collage, picture that is not floated, table, code or maths block, quote or callout, or horizontal rule; that block starts below the picture. A second floated picture also starts below the first, so floated pictures never sit side by side.
- **Readable line.** A picture floats only when at least 16em of text width is left beside it (column width minus picture width minus gap). Otherwise it is shown as an ordinary picture, exactly as without the plugin. One rule covers phones, narrow panes and paper sizes.
- **Reading view.** The picture is floated where it stands, inside its own paragraph, with CSS. The paragraph is never split into new blocks: split blocks would have to be registered with Obsidian's private section list, or its scrolling code removes them.
- **Live Preview.** Text does not wrap. A floated line in the editor has no height, so the lines after it would paint over the picture and the cursor would misbehave (AutoGallery hit the same limit). The picture is shown at its width, against its side, with the text below it, so the author sees the size and side they chose; wrapping is seen in Reading view and in print. A faint dashed box fills the space beside the picture, saying "Text wraps here in Reading view and print", with a dimmed arrow at its foot pointing up from a line: the text below moves up into this space. It is shown only while the picture floats, takes no clicks, is hidden from screen readers and does not print. Obsidian's resize corner is hidden on a picture with `pw:float`: its drag writes a pixel width, which a floated picture ignores.
- **Lightbox.** A floated picture keeps Obsidian's own click behaviour, like any other single picture (6.1).
- **Print.** On paper the picture is never cut at a page edge. A floated picture that does not fit at the foot of a page moves to the next page, as CSS floats do, and the text that would have wrapped beside it stays where it is.
### 5.7 Height limit for single pictures

Opt-in setting, off by default (decided 2026-12-05, PAT-69). Obsidian draws a single picture at the full width of the column, so a portrait becomes a tower that pushes the text far down.

- **Rule.** With the setting on, a single picture with no size of its own is drawn no taller than the maximum height (pixels, 200 to 1600 in steps of 20, default 500), keeping its shape. Obsidian's limit to the column width still applies, so a picture is at most as wide as the column and at most as tall as the limit, whichever comes first. A landscape is capped only where the column is wide enough to make it taller than the limit; a picture smaller than both is unchanged (never enlarged).
- **Display only.** Nothing is written to the note, so changing the setting updates every open note at once, and without the plugin the picture is drawn as Obsidian draws it.
- **A size always wins.** A picture with a size in its embed (`![[photo.jpg|300]]`, `![alt|300](photo.jpg)`, or a size from dragging its corner), or a width set by another plugin, is drawn exactly as without this setting.
- **Which pictures.** Pictures in Reading view, Live Preview and print, including pictures in callouts, lists and tables and Markdown-link images. Not pictures in auto-galleries or collages, which have their own layout, and not a floated picture while it floats (5.6), whose width it sets itself; a floated picture shown as an ordinary picture on a narrow column is capped like one. Not in a note with `patchwork: false`.
- **Alignment.** The capped picture keeps the theme's alignment (most themes put it on the left). Centring a picture is a separate, per-picture choice (`pw:center`, 5.8).

### 5.8 Centred pictures

Opt-in, per picture (decided 2026-12-05, PAT-70). Many themes draw a picture narrower than the column against the left edge; the author may centre one picture without a theme or snippet.

```markdown
![[lioness.jpg|The lioness|pw:center|300]]
```

- **Which pictures.** The same as for `pw:float` (5.6): a single image embed in a top-level paragraph (in Live Preview, a top-level line), not in collages, other callouts, lists or tables, and not wrapped in a link. A centred picture is never part of an auto-gallery. With `pw:float` as well, the picture floats and `pw:center` is ignored.
- **Size.** Centring never changes the size: Obsidian's size (`|300`), the height limit (5.7) or the full column width, as without it. A picture as wide as the column looks the same centred or not.
- **Text.** Text after the picture in the same paragraph starts on the line below it. Nothing wraps beside a centred picture.
- **Everywhere.** Reading view, Live Preview and print, with CSS on Obsidian's own picture element; nothing is split or rebuilt. There is no readable-line rule: centring needs no room beside the picture.
- **Without the plugin.** The picture is drawn as Obsidian draws it; `pw:center` becomes part of its alt text, as other parameters do.

### 5.9 Captions in the note

PAT-71, after spike PAT-75. A picture's caption (4.3) can show in the note as well as in the lightbox.

- **Galleries:** Lightbox only (default), Underneath the pictures, or Overlaid on the pictures. A plugin-wide default, which a note can override for all its galleries with the property `patchwork-captions` (`lightbox`, `under` or `overlay`, any case; anything else is ignored) (6.5).
- **Collages:** Lightbox only (default) or Overlaid. A plugin-wide default, which a collage can override with `pw:captions=lightbox|overlay` in its header (6.5). Collages have no Underneath: their cells have fixed shapes, and text under them would break the template. Pictures past a collage's ninth, shown as a gallery after it, follow the collage's choice.
- **Single pictures** (PAT-149): single pictures do not open in the lightbox, so a caption is not shown unless the picture has `pw:captions` on its embed (the Picture dialog's Show caption On, 6.8). Where such captions go is one plugin-wide setting, **Single picture captions**: Underneath the picture (default) or Overlaid on it. On or off is the picture's choice; the style is the plugin's, so all single pictures look alike. The caption goes inside the picture's element, so it moves with a float, centring and a crop. Overlaid is as for collages; Underneath is the picture's caption in full, wrapped, in the caption font and the theme's muted text colour, never wider than the picture. Only on Obsidian's picture element: a markdown image drawn as a bare `<img>` shows no caption. Ignored on pictures in a gallery or collage, whose block decides. Without the plugin `pw:captions` is alt text, which Obsidian does not show.
- **Which text:** only a real caption. Parameters (`pw:…`), a bare number width and the file name Obsidian puts in the alt text of an uncaptioned picture are never shown; `pw:caption=2024` is.
- **Overlaid:** on the picture's bottom edge, in the lightbox caption's font, background (None, Pill, Band) and colours (6.1), at its own size: "Size in notes" (under Captions in the settings tab), 0.7 to 1.2 times Obsidian's small interface text (default 1). At most two lines, ending in an ellipsis; clipped by the cell's corner radius. A collage cell smaller than about 110 by 90 pixels shows no caption, so a phone-width collage is not covered in text. Gallery pictures always show theirs: hiding some captions in a row looks like a mistake.
- **Underneath (galleries):** a one-line band, centred, in the caption font (6.1) and the theme's muted text colour, below every picture of a row that has a caption, including pictures without one, so the row stays aligned. Long captions end in an ellipsis. Rows with no captions get no band. The band is added below the pictures: the row-height target and cap (5.1) size the pictures only, so pictures are the same size with or without captions.
- **Screen readers** hear each caption once: the caption drawn in the note is hidden from them, and the picture keeps it (Reading view: "Open <caption> in the image viewer"; Live Preview gallery pictures have it as alt text).
- The editor dialog's preview (6.3) shows the chosen caption style.
- Without the plugin, the property and the header value are ordinary text and change nothing.

### 5.10 Cropped single pictures

Opt-in, per picture (decided 2026-12-11, PAT-134; built in PAT-147). A tall portrait or a busy wide shot can be shown at a chosen shape, with its subject kept in view, as gallery pictures can.

```markdown
![[moon-gate.jpg|The moon gate|pw:crop=1:1|pw:focus=50,60]]
```

- **Which pictures.** The same single pictures as for `pw:float` (5.6). A picture with `pw:crop` in an auto-gallery is a gallery cell, shaped as in 4.3; `pw:crop` does not keep a picture out of a gallery.
- **Shape.** The picture keeps the width it would have without the crop (the column, Obsidian's size `|300`, a float's width, or what the height limit leaves) and takes the crop's shape. It covers that shape, with `pw:focus` (default 50,50) as centred as the crop allows, as in gallery cells. A size written as width and height (`|300x200`) wins over the shape.
- **With other parameters.** A floated picture keeps its float width; a centred picture stays centred; the height limit (5.7) applies to the cropped shape, so a cropped portrait is no taller than the limit.
- **Everywhere.** Reading view, Live Preview and print, with CSS on Obsidian's own picture element (`aspect-ratio`, `object-fit: cover`, and `object-position` worked out from the focus and the image's shape once it has loaded). Nothing is written to the note.
- **Lightbox.** Shows the whole picture.
- **Without the plugin, or with the note off.** The whole picture shows, uncropped; `pw:crop` and `pw:focus` are alt text, which Obsidian does not show.
- **Not offered.** A free crop rectangle (`pw:crop=x,y,w,h`): a shape plus a focus point keeps the subject framed when the shape changes.

## 6. Interactions

Where each action lives (PAT-137):
- **The picture menu** (6.7, right-click or tap-and-hold, and a single picture's Patchwork button): one-click actions on the picture clicked, such as split, join, move out, move, align and width, each offered only where it applies.
- **The editor dialog** (6.3): anything that needs a preview or the whole block in view, such as reordering by drag, focus point, layout, height and captions. Actions on the selected picture that the menu also has (Split here, Move out, Shape, Replace, Remove) may appear in both.
- **Hover controls** (the block toolbar, a single picture's Patchwork button and drag grip): a visible way in, kept to one or two buttons, since right-click is not visible.
- **The settings popover** (6.5): how a block looks, with sliders and live feedback.
- **Commands**: the keyboard route to the same actions.

### 6.1 Lightbox (both features)
- Click or tap an image to open it alone, full size, fit to screen.
- Next/previous (arrows, swipe, keyboard left/right), Escape or tap background to close, pinch/scroll zoom.
- Navigates within the same gallery or collage, in note order, whatever order the layout draws its cells in (PAT-110). Pictures past a collage's ninth, shown as a gallery after it, are part of the collage: clicking any of them steps through all of its pictures. Shows the caption if there is one: the same real caption as in notes (5.9), so never parameters or the file name Obsidian puts in an uncaptioned picture's alt text, whether the viewer is opened by a click or by the command.
- The caption sits on the bottom edge of the picture as fitted to the screen, as wide as the picture, for wide and tall pictures alike, and follows window resizes. It fades out while zoomed in. A long caption wraps (at most five lines) and never grows past the picture.
- Caption look (settings, plugin-wide): font (Interface, Text or Monospace from Obsidian's Appearance settings, or Custom: typed font names, each quoted and falling back to the interface font), size (0.75 to 1.5 times the interface text size), background (None: a text shadow; Pill: a rounded shape behind the text; Band: a strip across the picture's full width), text colour, and background colour with opacity in percent. Colours are fixed, not themed, because the caption is over a photo. The same look is used for captions overlaid in notes (5.9), at their own size; captions underneath gallery pictures share only the font, and keep the theme's muted text colour, because they sit on the page. Defaults keep the original look: interface font, white text with a shadow, no background.
- Pure DOM, no library. Must work on mobile.
- Keyboard: in Reading view, Tab reaches each picture of a gallery or collage (with a focus ring); Enter or Space opens it. Each picture is named "Open <caption or file name> in the image viewer", through a hidden label, so the name is not shown as a hover tooltip. Live Preview pictures are not Tab stops: they would take focus from the text. While the viewer is open, Tab and Shift+Tab stay inside it (Previous, Next, Close), and closing returns focus to the picture. In Live Preview the cursor can be put in a block (a gallery stays drawn and outlined; a collage shows its lines), so the command "Show the gallery or collage at the cursor in the image viewer" opens the viewer on the picture the cursor is on.
- The picture in the viewer has its caption, or its file name, as alt text.
- Clicking a picture in Live Preview moves the text cursor out of the way, just outside the picture's gallery or collage, never into it (a collage would show its lines), on the side nearer the click: the end of the nearest line with text above it for a click in the top half, the start of the nearest line with text below for the bottom half (`cursorBesideBlock`, `core/block.ts`; `livePreview/lightboxCursor.ts`). Blank lines are passed over, because text typed on a blank line next to a gallery would join its paragraph and stop it being a gallery; frontmatter and other blocks are never chosen. With no such line on either side, the cursor stays. The command that opens the viewer from the cursor leaves the cursor where it is (PAT-191, PAT-192).
- Closing the viewer returns focus to where it was. Opened by a click in the editor, that is the note's text, with its cursor beside the block, so typing goes on next to the pictures.
- Closing the viewer leaves the note scrolled where it was when the viewer opened (PAT-191, PAT-192). Focusing the editor again scrolls its cursor into view. Since a click has put the cursor next to the picture, that cursor is already on screen; the viewer also notes the scroll position of every scrolled box around the picture when it opens (`markScroll`, `core/scroll.ts`) and puts them back once after focus returns.
- Screen readers announce it as a dialog named "Image viewer". The name gets no hover tooltip, and closing the viewer leaves no tooltip from it or its buttons on screen.
- Opens only for images inside our galleries and collages. It replaces Obsidian's built-in in-place image zoom for those images (which has no next/previous); other images keep Obsidian's behaviour. Images wrapped in links are left alone.
- In Live Preview a click opens the lightbox, so each auto-gallery has a small `</>` button (shown on hover, always on touch) that reveals the source for editing.

### 6.2 Insert images, Insert gallery and Insert collage commands
- Command palette: "Insert images", "Insert gallery" and "Insert collage". Each opens the editor dialog (6.3) on a new, empty draft: a gallery draft for the first two, a collage draft for the third. There is no separate insert window. Focus starts in the image list's search box, so a name can be typed at once; a block already in the note opens with focus on the dialog, as before.
- Nothing is written to the note or the vault until Insert. The footer is Cancel and Insert. Insert writes at the cursor, as one undo step.
- What Insert writes follows the number of images (PAT-202, `draftNoun` and `canInsertDraft` in `core/draft.ts`). A gallery draft with one image, whichever command opened it, writes a single image line; with two or more, one gallery. A collage needs 2 images.
- The dialog says what will be inserted: its title and icon, the footer's hint and the Insert button read Image, Gallery or Collage for the current images ("Insert image", "Insert gallery"). An empty draft goes by its command: Images, Gallery or Collage.
- The image count comes from the images added, and the layout strip follows it; a layout can only be chosen once there are 2. A gallery draft has no layout strip. A click in the image tray adds an image, or replaces the selected one. Any image can be removed, down to none. Split here is not offered. Convert switches the draft between collage and gallery, as an undo step of the draft. Convert to collage is disabled below 2 images, and with one image the hint says a collage needs 2.
- A gallery is inserted as one image embed per line, with blank lines added where it would otherwise merge with neighbouring images, quotes or text. `pw:solo` is dropped from images put into it.
- With galleries turned off in settings, Insert gallery (and converting an Insert collage draft to a gallery) shows a notice saying so and does nothing else. Insert images still works: two or more images are written on consecutive lines, and the dialog calls them Images and says they will show as separate images because galleries are off.
- Images from the device, pasted or dropped are previewed from memory and copied into the attachment folder only on Insert. Undo and Redo (buttons and Cmd/Ctrl+Z) act on the draft only.
- Cancel, Close, Escape or clicking outside discards the draft, asking first if it has images. The dialog covers the whole window and Obsidian's hotkeys are off while it is open. If its note stops being shown all the same, the draft is discarded with a notice.
- If the cursor is inside a collage or other quote block, a table, an image link, a code block or the frontmatter, the new block goes after it (before a code block that never closes), so nothing is cut in two. A code fence straight after a table's rows ends the table, even if its lines contain `|`, so the block never lands inside the code (PAT-124).
- Frontmatter, everywhere the plugin looks for it (galleries, floats, insert position, `patchwork: false`, a note's gallery properties) is decided by one core helper (`core/frontmatter.ts`, PAT-111): a first line of `---` and a later line of `---`, spaces around either allowed. A first line of `---` that nothing closes follows Obsidian, which reads it two ways: the note has no properties (so no `patchwork: false` or gallery properties), and Reading view draws the line as a divider, with galleries and floats below it as usual; Live Preview shows the rest of the note as unfinished properties, in plain text with no pictures, so Patchwork draws nothing there either.
- With a selection, the selected image embeds prefill the draft, keeping their captions and settings. On Insert, only those still in the collage move into it; all other selected content stays. Only image lines of the note itself or of a collage count: an image in a plain quote or another kind of callout is part of that quote and stays where it is, even when the selection starts below the quote's first line (PAT-125).
- Works on mobile.

### 6.3 Editing collages and galleries (Live Preview)

Two ways to edit, and the visual one only writes the same markdown the first one edits by hand:
1. **Source:** change the order of the lines, or the callout type that selects the template.
2. **Visual:** a small toolbar on each gallery and collage, then a floating editor panel.

Mechanism (proved in a spike, 2026-11-29): a rendered collage is mapped back to the note with `EditorView.findFromDOM` and `posAtDOM`, which returns the callout's header line. Every edit is one editor transaction that rewrites the block's text, so it is a single undo step. All text rewriting lives in pure, tested helpers: swap, move or remove an image embed (`src/core/edit.ts`), change the template id and header settings (`src/core/layoutEdit.ts`), set or clear a `pw:` parameter (`src/core/embedEdit.ts`, through the segment grammar in `src/core/embedSegments.ts`), and convert or split a block (`src/core/convert.ts`). The UI only chooses which action to apply. The panel tracks its block through document changes by mapping its position, so it survives the block being re-rendered. The dialog and the settings popover follow their block by one rule (`followChange` in `src/core/block.ts`, PAT-121): the editor's mapping, kept before an insert at the position, checked against the block's images (with same-line galleries as set). After an edit of its own, the dialog points at the block it just wrote, after any blank lines it put in front (`startAfterReplace`), since an identical copy elsewhere would otherwise look like the block. Both read the block at a line with `blockAt`, and a draft with `describeBlock`.

**Toolbar.** Three small icon buttons at the top right of each block (left of Obsidian's own source button on a collage): Edit, Source (reveals the plain markdown) and Settings. Source puts the cursor at the block and never changes the note's mode. Live Preview then shows a collage as its callout's lines, and a gallery as Obsidian's own pictures one under another (Live Preview draws image lines as pictures) until the cursor leaves it. A gallery's lines show as text only in Source mode, which the user chooses. Shown on hover, always on touch, and when focused with the keyboard. Live Preview only; Reading view stays read-only. The toolbar cannot be reached by keyboard (it would take focus from the text), so the command "Edit the gallery or collage at the cursor" opens the editor for the block the cursor is in. Likewise "Show the settings of the gallery or collage at the cursor" opens the Settings popover (6.5) for it. When the plugin is turned on or updated with a note open, collages already shown in Live Preview are drawn again, so their toolbar buttons work without reopening the note.

**Editor dialog** (a large dialog centred over the note's pane with a dimmed backdrop; full screen on phones). For a block already in the note, every action is applied to the note immediately (a new collage or gallery works on a draft instead, 6.2), so clicking outside, Escape or Done just closes it. It also closes when its tab is closed or hidden, or shows another note:
- Keys, the same in the editor dialog and the Picture dialog (PAT-166): Tab and Shift+Tab go round the dialog; Escape closes it (or leaves the Position view); Cmd/Ctrl+Z, and Shift+Cmd/Ctrl+Z or Ctrl+Y, are the dialog's Undo and Redo, as its buttons (the note's history for a block in the note, the draft's for a new one), except in a text field, which undoes its own typing; a caption field keeps Escape to put back its saved text. Focus stays where it was in the dialog after Undo or Redo.
- Header, laid out like the Picture dialog's (6.8): the type's icon, the word Collage or Gallery in bold, then the image count in grey, with Undo, Redo and Close on the right. There is no "Edit" or "New": a new collage or gallery is told apart by its Insert and Cancel buttons. A collage icon of uneven tiles is orange, a gallery icon of equal-height rows blue (the Picture dialog's icon takes the accent colour), all from the theme's colours. The icon and the word carry the type, so it is clear without colour; the header wraps on narrow screens.
- Footer, also like the Picture dialog's: the hint on the left and the whole-block buttons side by side on the right: Convert, then Done (or Cancel and Insert for a new block). With an image selected, its action buttons take the footer's full width, and its caption field sits beside the whole-block buttons below them. On a narrow dialog the whole-block buttons take a row of their own, full width. The footer keeps one height whether or not an image is selected, so selecting never resizes the preview.
- A schematic of the block: for a collage, the template with the real images in their slots; for a gallery, the images in order. Undo and Redo buttons act on the editor's history. A collage's schematic keeps its true shape and scales down, centred, to fit the room it has, so a tall collage (a high Height, or a portrait shape from Auto or "Fit to pictures") is never cut off: the column's height in the wide layout (60% of it when the images past the ninth are listed below, so their warning and at least a row of them stay in view), and half the screen in the one-column layout, where the controls below it should not jump.
- Dragging works with a mouse, a finger or a pen. A collage is fixed cells, so you drop onto a cell: dragging one slot onto another swaps them, and the cell under the pointer is outlined. A gallery is an ordered row, so you drop between pictures: while dragging, a bar in the gap shows where the picture will land, decided by which half of the picture under the pointer it is over, and the picture moves there. No bar shows next to the dragged picture itself, where a drop would change nothing. A tap only selects (or, on the selected image, deselects); it never swaps, since a second tap meant to select another image swapped them by mistake (PAT-146). Alt+arrow keys move the selected image.
- Click an image for its actions: remove (from the note only, never the vault), replace from disk, replace from the clipboard (Cmd/Ctrl+V with the slot selected), set focus point (collages, and gallery images with a shape), edit caption, Split here (not on the first image or in a new block) and, in a gallery, Move out. A gallery split or move-out is one undo step written with the picture menu's rules (6.7); since the block may stop being a gallery, the dialog then closes with a notice saying what happened.
- Shape (galleries only): the first image action is a "Shape" menu: Original, Square 1:1, then landscape 4:3, 3:2, 16:9 and portrait 3:4, 2:3. Picking one writes `pw:crop`, Original removes it; one change is one undo step. There are no freehand ratios, to keep the editor simple. A ratio written by hand that matches a preset shows as that preset; any other shows as "5:4 (custom)" and is kept until another shape is picked. Collages have no Shape menu.
- Focus point: "Position…" opens a frame the shape of the slot (with a rule-of-thirds grid); drag the picture inside it, or use the arrow keys; double-click or Reset returns it to the centre. One drag is one undo step. The arrow keys move the focus point as they do in the Picture dialog (6.8): by 1, with Shift by 10, as far as the frame allows, saved the same moment after the last press and before Undo, Redo, Back, Done or closing. It stores the point at the frame centre as `pw:focus=x,y`; each cell converts that to the crop that keeps the point in view (src/core/focus.ts), so it survives layout, count and window changes. Offered for collages, and for a gallery image that has a shape, where the frame is the image's cell in its row. Other gallery images are shown whole, so there is nothing to position; a `pw:focus` written by hand still applies where such a row crops (at the height cap).
- Caption: a text field for the selected image, stored as the first text segment of the embed (`![[a.jpg|Caption|pw:focus=…]]`) and shown in the lightbox, and in the note when captions show there (5.9). For a collage, a Captions choice (Lightbox, Overlaid) under the layout sets `pw:captions`, as the popover does, with the same default tag and reset arrow. The preview shows overlaid captions on a collage, and a gallery's captions as its note shows them.
- The image count is derived from the images: adding an image (tap a tray image with nothing selected, Add from your device, paste with nothing selected, or drop) adds a slot at the end, or in a gallery in the gap a tray image or a file is dropped in; `x` removes one. There is no `+` tile. The layout strip shows only templates for that count. This avoids count mismatches inside the editor. A collage needs at least 2 images.
- Layout strip (collage): thumbnails of the templates for the current count, after an Auto tile of the same size, filled and ticked while Auto is on.
- Changes the user did not make: the dialog redraws when a picture's shape becomes known and when the note changes from outside (a sync, another pane). Such a redraw waits while a mouse button, finger or pen is down in the dialog (dragging a slot, a tray image, the Height slider or the picture in the Position view, or a click not done yet) and while a caption is being typed, and runs when that ends. A focus point moved with the arrow keys and not saved yet is saved first. The selection, the Position view, a drag and a caption being typed go with their picture when pictures are added, removed or moved around it (`followPictures`, `src/core/followPictures.ts`). The same goes for the picture Replace was opened for while the file picker is open. A picture is found again only when it is certain: its file is in the note once, before and after; or as often as before, with everything from the first to the last copy unchanged, settings included. Links with the same file name count as copies, whatever their folder. Otherwise the change is not saved and a notice says so; a file or tray image dropped on such a picture is not added either. Not covered yet: the place a picked, pasted or dropped file goes to is fixed once its file starts being saved, so an outside change during that moment can still shift it. Undo or Redo ends a drag under way. The caption being typed is saved before any other change made in the dialog, and by a click outside it.
- Height and fit (collage): under the layout strip, a Height slider edits the collage's own `pw:height`, the same value as the gear popover (6.5), with the same range, a default or custom tag and a reset arrow. Dragging resizes the preview; releasing writes the note as one undo step. For a layout picked by hand, "Fit to pictures" gives that layout the overall shape Auto would choose for it (the one that crops these images least, 5.3), written as `pw:aspect`, and sets the height back to 1 (it clears `pw:height`, or writes `pw:height=1` when the plugin default is not 1), so the result is exactly that shape. One undo step. Height then scales from the fitted shape, as it does for Auto, so the two combine: once the kept shape is the fitted one, the button gives way to a "Fitted to pictures" status, whatever the height. It is disabled when the layout's own designed shape already crops least, and not offered for Auto, which fits itself. Whenever a layout picked by hand keeps a shape (`pw:aspect`, from a fit or from locking an Auto collage), "Use layout's shape" removes it in one undo step, returning to the designed shape and keeping the height.
- Image tray: vault images with search, plus shortcuts for images already in this note and images in the note's folder. The list holds every matching image: tiles are drawn 60 at a time as it is scrolled, with lazy thumbnails, and a line above it gives the number of images. A Sort button beside the search field opens a menu of six orders in the words of Obsidian's file explorer: File name (A to Z, Z to A), Modified time and Created time (new to old, old to new). The current one is ticked; the default is Modified time (new to old). Names compare without their folder or extension, ignoring case, with 9 before 10; images with the same time are listed by name. The order applies under every filter. A search lists the best match first, and equally good matches in the chosen order. The choice is saved as the setting `trayOrder`, which the settings tab neither shows nor resets. The list keeps its place when the dialog redraws, and is made again from the vault only when its filter, search or order changes, or the vault's images do. Images already used in the block are dimmed and ticked. Tap an image to add it at the end, or, with a slot selected, to replace that slot. Dragged, it replaces the collage cell it is dropped on, or in a gallery is inserted in the gap the bar shows (one undo step); dragging never replaces a gallery picture (select it and tap, or use Replace…). An image file dropped from the desktop on a picture, or in a gallery in the gap beside one, goes where a dragged tray image let go at that point would (PAT-220: the picture is found by the same lookup, `dropTargetAt` in `src/ui/dragSwap.ts`, which in a gallery reaches 14 px from the pointer so the thin gaps count; the place is `trayDrop` and the rewrite `placeEmbeds`, both in `src/core/arrange.ts`): on a collage cell the file replaces that cell's picture; on a gallery picture or in the gap beside it, it is inserted in the gap on the side of that picture the pointer is over (its left half: before it; its right half: after it), and never replaces it. Two things differ from a tray drag. Away from the pictures (the tray, the controls, a collage's gaps, the dialog's edges) a dropped file is added at the end, where a tray drag let go there does nothing. And no bar or outline is drawn while a file is dragged over the dialog. Several files dropped together stay together in their order: in a gallery all go into the gap, in a collage the first replaces the cell and the rest are added at the end. A pasted image replaces the selected picture, or is added at the end with nothing selected. Files dropped from the desktop and pasted images are saved into the attachment folder at once (in a new draft, on Insert).
- Convert: "Convert to collage" / "Convert to gallery", with the icon of the type it converts to, adds or removes the callout wrapper. The header's icon and word change with it.
- Keyboard: the dialog is modal, so Tab and Shift+Tab wrap around inside it. Each slot is a button named "Image N: <caption or file name>"; Enter or Space selects it. The selected image's actions (Shape, Position, Replace, Remove, Caption) come next in the Tab order, before the tray. The image tray is one Tab stop: arrow keys, Home and End move through the whole list, drawing more images as needed, Enter adds or replaces, and focus stays on that image. The caption saves on Enter, and Tab moves on from it. Every stop shows a focus ring. The dialog's name is not shown as a hover tooltip.

### 6.4 Auto-gallery editing
- Reordering uses the editor panel (6.3), shared with collage swapping, which resolves the problem of Live Preview making in-place reordering close to impossible (Obsidian's own image drag also scrambled lines in the test vault). Source editing stays possible. Tracked as ticket PAT-2.
- Splitting, joining and moving pictures out use the picture menu (6.7) or its commands, so the blank line between pictures need not be typed.
- Reading view stays read-only.

### 6.5 Settings
- Standard Obsidian settings tab (Settings, Patchwork) holds the **plugin-wide defaults**, and is the only place they are changed (PAT-74). Each gallery and collage has a toolbar gear that opens a small popover for that block alone: a collage's own settings, or the gallery settings of the note a gallery is in; its Plugin settings link opens the tab. Where there is nothing to save to (a collage the editor cannot find, as in Reading view, or a gallery with no note) the popover only points to the tab. Changes in the tab apply live in Live Preview and Reading view, and are saved (validated, clamped to ranges) in the plugin's data file. Collages already shown are redrawn when a setting that changes their layout (height, captions) changes. If the data file changes outside the plugin (Obsidian Sync from another device, or edited by hand), the plugin loads it, validates it the same way, and applies it at once.
- **Collages have their own settings that override the defaults.** They are stored in the callout header's metadata, so they live in the note and survive without the plugin: `> [!collage-3d|pw:gap=2 pw:radius=12 pw:height=1.2 pw:frame=thick pw:frame-color=white pw:captions=overlay]` (`pw:frame` is `none`, `hairline` or `thick`; `pw:captions` is `lightbox` or `overlay` (5.9); `pw:frame-color` is `auto`, `white`, `black`, `grey` or `accent`; any other value is ignored; `pw:height` is a height multiplier: 1 keeps the shape, below 1 is shorter, above 1 taller; range 0.5 to 1.5 in steps of 0.1, so the default 1 sits mid-slider, and a value above 1.5 written by an earlier version is read as 1.5; an older `pw:fit` or `pw:nofit` is ignored). The collage popover, and the Height slider in the editor dialog (6.3), edit only that collage: each value shows whether it is the default or overridden, has a reset arrow, and "Reset to plugin defaults" clears every override in one undo step. Anything not overridden follows the defaults, including later changes to them.
- **Galleries have no header, so a note can set its own gallery settings in its properties** (PAT-74), beside `patchwork: false`: `patchwork-gap`, `patchwork-radius`, `patchwork-row-height`, `patchwork-frame`, `patchwork-frame-color` and `patchwork-captions` (5.9) apply to every gallery in that note. Values and ranges are those of the plugin settings (gap 0 to 24, corner radius 0 to 24, row height 120 to 480 in steps of 20, numbers clamped and rounded to the step; frame and frame colour as for `pw:frame` and `pw:frame-color`, any case); any other value is ignored. Anything not set follows the plugin-wide gallery settings, including later changes to them. Most images per row stays plugin-wide, because rows are fitted to the pictures' shapes (row height can be set per note: it is the target the fitting aims for), and collages keep their own settings (above). Without the plugin these are ordinary properties. Live Preview follows an edit to them at once; Reading view on its next render.
- **The gallery popover edits only these properties of its note** ("Galleries in this note"), as the collage popover edits only its collage: each value shows whether it is the default or the note's own, has a reset arrow, and "Reset to plugin defaults" removes them all (Obsidian removes the properties block when it is left empty). Most images per row is set only in the settings tab. To style one gallery on its own, convert it to a collage in the editor.
- **Popover layout** (PAT-81): the title, the Plugin settings link and a ✕ close button (PAT-84; clicking outside the popover and Escape also close it, but nothing on screen says so; scrolling the note leaves it open, so you can see how a change looks further down); a short hint saying what the settings apply to, with the scope itself ("this collage only", "every gallery in this note") highlighted in the accent colour, because most people do not read the hint; the sliders (gap, corner radius, then height for a collage or row height for a gallery's note); a clear break; the choice groups (frame, frame colour while there is a frame, captions); and a labelled "Reset to plugin defaults" button under them, disabled while nothing is overridden. Last, below a divider, the per-note switch "Use Patchwork in this note" with a one-line hint that off shows the note's pictures as plain Obsidian images: it is about the whole note, not this block, and turning it off removes the block and its gear, so it is not the first control. Tab follows this order.
- Options: auto-gallery on or off, same-line detection, most images per row, row height, gap, corner radius, frame, frame colour and captions for galleries; gap, corner radius, height, frame, frame colour and captions for collages (5.4, 5.9); caption size in notes (settings tab only); lightbox on or off; lightbox caption font, size, background and colours (settings tab only, with a live preview); for floated and centred pictures, the default float width (20% to 60%, default 40%) and the Patchwork button on or off (default on), settings tab only; the height limit for single pictures on or off (default off) and its maximum height (5.7), settings tab only. A note's own gap, corner radius, row height, frame and frame colour for its galleries are properties in the note (above). The popover also has the per-note switch (`patchwork: false`; also the command "Patchwork: Turn on or off in this note") and a link to the full tab. The property turns Patchwork off when its value is false, or the text `false`, `no` or `off`, in any case, and its name may be in any case; any other value, or none, leaves it on. One core rule (`isOffValue` in `core/noteSettings.ts`) decides for Live Preview, which reads the note's text, and for Reading view, the commands and the popover, which read the parsed properties (PAT-112). The switch writes `patchwork: false` and, turning a note back on, removes the property whatever its value.
- Keyboard: from the command "Show the settings of the gallery or collage at the cursor", the popover opens under the block's toolbar Settings button, as after a click (the editor draws the block once the popover takes focus), or at the cursor if the block is not drawn, with focus on its first setting. Arrow keys change a slider and each change is saved, as releasing a dragged slider is. Tab and Shift+Tab go round the popover's controls; after a reset, focus moves to that setting's slider. Escape closes it and returns focus to where it was: the note, at the same cursor position. Every control shows a focus ring.
- The settings tab is grouped by where each setting applies (PAT-83): **Galleries** (auto-gallery on or off, same-line detection, most images per row, row height, gap, corner radius, frame, frame colour, captions), **Collages** (gap, corner radius, height, frame, frame colour, captions), **Single pictures** (default float width, Patchwork button, the height limit and its maximum), **Lightbox** (on or off), **Captions** (font, used for every caption; size in notes; size in the lightbox, hidden while the lightbox is off), **Captions over pictures** (a preview, background, text colour, background colour and opacity, which apply in the lightbox and to overlaid captions in notes), and **Notes**. With the lightbox off, Lightbox only captions are not shown anywhere, and the caption placement descriptions say so.
- In the settings tab, a reset arrow hidden because its value is the default is also out of the Tab order, so Tab runs through every control.
- The settings are listed once, as data, in `src/core/settingsCatalog.ts` (section, name, description, kind of control, search aliases, and when a row is shown). The tab gives them to Obsidian as setting definitions, so the search in Settings finds each one and opens Patchwork's tab at it; a row hidden because it does not apply is left out of search (PAT-95). This needs Obsidian 1.13, the plugin's minimum version (PAT-187).
- Not in the first version: toolbar hover behaviour. It is in the polish milestone.

### 6.6 Alignment and width of single pictures (PAT-137)
- A picture that can float or be centred (5.6, 5.8) is aligned and sized from the picture menu (6.7): **Float left**, **Centre**, **Float right** and **Don't float or centre**, with the current choice ticked, and for a floated picture **Width**, a submenu of 25%, 33%, 40% and 50% with the current width ticked and the default marked. A width written by hand that is not a preset is listed among them, ticked, and kept until another is picked. Picking the current choice changes nothing. The choices are a pure function (`alignChoicesAt` in `src/core/float.ts`).
- In Live Preview such a picture shows one **Patchwork button** (Patchwork's icon, Lucide `layout-panel-left` as on the directory listing, named "Patchwork: align, size or edit") in Obsidian's own hover bar, just after the drag grip (6.9) on the picture (with Zoom and Edit), so it appears and hides with it: on hover, and on touch always. It opens the picture menu as a menu of its own under the button, by click, Enter or Space. The bar is not plugin API (Obsidian 1.15: `div.embed-actions` holding `div.embed-action`), so where it is missing Patchwork makes a bar with the same classes in the same corner. Obsidian decides once, when it builds a picture, whether the picture is too narrow for its bar (under 80px), sometimes before the picture has a width; Patchwork measures again and shows the bar on a picture wide enough. The button replaced four alignment buttons (PAT-65) in PAT-137.
- A picture with `pw:float` that does not fit (the readable-line rule) shows as an ordinary picture with its side still ticked: the menu shows what the note says. A picture with both `pw:float` and `pw:center` shows its side ticked, as it floats.
- Float left and Float right write `pw:float` into the picture's embed with the default width (`pw:float=right,40`), or change only the side if it already has a width. Centre writes `pw:center`, before a size if the embed ends in one. One alignment at a time: floating removes `pw:center`, Centre removes `pw:float`, and Don't float or centre removes both. A width writes only the number after the comma. Each is one undo step, and the link, caption, size and other parameters are kept, with `pw:float` where it was among them. The result shows at once: the picture moves to its side at its width (in Live Preview the text stays below it, 5.6), or to the middle at its own size.
- Not offered for pictures in a gallery (drawn or with its source shown), collage, list, table or other callout, or wrapped in a link, nor in Reading view. The button does not print.
- A setting, "Patchwork button", hides the button everywhere; the picture menu still opens on right-click, and `pw:float` and `pw:center` written by hand, and the commands, still work.
- Keyboard: Live Preview pictures are not Tab stops (6.1), so four commands act on the picture at the cursor (the one the cursor is in, or the only one on its line): "Float the picture at the cursor left", "Float the picture at the cursor right", "Centre the picture at the cursor" and "Stop floating or centring the picture at the cursor". Each is offered only when it would change that picture. There are no width commands: four more commands would crowd the palette for a choice the menu shows better.

### 6.7 Picture menu (PAT-133)
- Right-clicking a picture in Live Preview (tap-and-hold on touch: Obsidian's iOS app turns a still 0.8-second hold into a right-click, and Android and Windows touch screens do so themselves) adds Patchwork's actions for it to the menu Obsidian already shows, below Obsidian's own items (Copy image, Open, Rename and the rest stay): its editor menu on a gallery picture, its image menu on a single picture. A collage picture gets Obsidian's callout menu, which plugins cannot add to, so there Patchwork shows its own menu instead, as does a single picture's Patchwork button (6.6).
- In Obsidian's menu, Patchwork's items always go in a **Patchwork** submenu (with Patchwork's icon), on gallery and single pictures alike, so they are kept together and it is clear they act on Patchwork's block. Menus of Patchwork's own (a collage picture, the Patchwork button) are flat. A group of choices (Width) is a submenu of its own. Submenus use `MenuItem.setSubmenu`, which Obsidian has but leaves out of its API types (PAT-136): if it is missing at run time, the items are shown flat instead. Obsidian announces its image menu as a file menu from a link; a listener on the window, which runs before Obsidian's, remembers which picture was right-clicked.
- The **Patchwork** entry sits above Obsidian's destructive items (**Delete image**), never below them. Obsidian orders a menu by its sections and puts one it has not seen last; from Obsidian 1.16 the image menu lists its destructive section before plugins add theirs, so Patchwork places its section just ahead of it (PAT-211), for a picture Obsidian draws (a single or floated picture). A gallery picture gets Obsidian's editor menu, which has no Delete: there the entry stays last. Where a menu has no destructive section yet, as in the image menu before 1.16, Obsidian's own order stands.
- Actions, each offered only where it changes the note, each one undo step of plain markdown (pure rules in `src/core/regroup.ts`). They are listed, and shown, from the smallest change to the largest, then Edit, then the destructive Remove; sections divide aligning, regrouping (Split, Join), Edit and Remove.
- Moves are not in the menu (PAT-157): dragging the picture by its grip (6.9, 6.10) moves it anywhere in one go, so Move up/down, Move to start/end of gallery and Move out of gallery, described below, are commands only. The menu's actions (`MENU_ACTIONS`) are chosen before actions with the same result are dropped, so Split before a gallery's last picture is still offered, though it gives the same note as Move out. The same rule orders every Patchwork menu and action row (see decisions, 2026-12-11):
  - **Float left, Centre, Float right, Don't float or centre, Width** on a single picture (6.6).
  - **Move to start/end of gallery** (PAT-139; a command only since PAT-157): the picture becomes the first or last of its gallery, on a line of its own; the others keep their order and stay one gallery. A picture sharing a line is cut out of it as for Move out. Not offered where the picture already is, nor on collage or single pictures.
  - **Move picture up/down** (a command only since PAT-157): a single picture alone on its line moves past the next paragraph, gallery, picture or code block, with blank lines on both sides. Lines left behind never form a new gallery by accident. Not in quotes, lists or code.
  - **Move out of gallery** (called Take out until PAT-141, renamed so it is not read as removing; a command only since PAT-157): the other pictures stay one gallery in their order, and the picture goes on its own line just after it, with a blank line between (PAT-138). A picture sharing a line is cut out of it, and a line it leaves empty goes. In a gallery of two, the pictures keep their order: the gallery is only split. To break a gallery in two, use Split.
  - **Split gallery/collage before this picture**: a blank line before it (a collage is split as the editor splits it, 6.3). A line holding several pictures is broken at the split.
  - **Join with the pictures above/below**: removes the blank lines between this gallery or picture and the next run of picture lines, only when the result is one gallery.
  - **Edit gallery…/Edit collage…** opens the editor dialog (6.3); on a single picture, **Edit picture…** opens the Picture dialog (6.8).
  - **Remove from gallery/collage** (PAT-141), last and in its own section: removes the picture's embed from the note, never its file (Obsidian's own Delete does that). A picture sharing a line is cut out of it as for Move out. A gallery left with one picture is that picture alone; no minimum is kept, as undo is at hand. A collage whose layout no longer fits the count switches to Auto, as the editor's Remove does, and a collage left with one picture becomes that picture, out of the callout. Not offered on single pictures, and not a command: it is a deliberate menu action.
- Not offered in callouts other than collages, tables, lists or quotes, in a note with Patchwork off, or in Reading view.
- Keyboard: the same actions, and the moves, are commands on the picture at the cursor ("Split the gallery or collage before the picture at the cursor", "Move the picture at the cursor out of its gallery", "Move the picture at the cursor to the start/end of its gallery", "Join … with the pictures above/below", "Move the picture at the cursor up/down"), each offered only when it would change the note. After a move the cursor follows the picture, so the command can be repeated.

### 6.8 Picture dialog (PAT-149)
- **Edit picture…** in a single picture's menu (6.7), and the command "Edit the picture at the cursor", open the Picture dialog on that picture: any picture that can be aligned (6.6), not one in a gallery, collage, list, quote or table. It covers the note's pane, like the editor dialog (6.3), and has a fixed size, so a portrait or a panorama does not change it: the picture fits a box as tall as the settings beside it, and the footer sits just below them. The footer holds the hint (what to do with the picture, and where its focus point is) on the left and Done on the right.
- Head: the picture icon, "Picture", the file name, then Undo, Redo and Close. Foot: Done.
- Left: the whole picture, fitted into a fixed box. With a shape chosen, a frame marks the part the page shows (the rest dimmed, with a rule-of-thirds grid and corner marks), and a dot marks the focus point. Pressing or dragging on the picture puts the focus point there; the frame follows as the page would crop (`cropFrame` in `src/core/picture.ts`). The arrow keys move it by 1 percent of the picture (with Shift by 10), on whole percentages. A run of key presses is one undo step: it is saved 400 ms after the last press, and before anything that must come after it (Undo, Redo, another change in the dialog, closing), so Undo straight after an arrow key undoes that move and nothing else. A drag is one undo step, written when it is let go; Undo, Redo or a replacement arriving during it writes it first and ends it, so moving on afterwards changes nothing. Steps, delay and the readout's wording ("Focus point: X% across, Y% down") are the same in the editor dialog's Position view (6.3), and measured on the picture in both, because the whole percentages `pw:focus` stores are what the readout shows, so one press is always one step of it; 400 ms leaves room for a run of separate presses: the steps and wording are in `src/core/focus.ts`, the waiting save in `src/core/pendingSave.ts`, held by the dialog shell. With the picture's own shape (Original), there is nothing to frame and the footer's hint says to pick a shape.
- Right, the picture panel (`src/ui/picturePanel.ts`), one labelled section under another: **Alignment** (None, Left, Centre, Right), **Width** (25%, 33%, 40%, 50%, plus a width written by hand; always shown so the panel does not shift, but dimmed and disabled unless the picture floats), **Shape** in two rows (Original, 1:1, 16:9; then 3:2, 4:3, 3:4, 2:3, and a ratio written by hand), **Caption** (saved on Enter or leaving the field; Escape puts back what was there), **Show caption** (On or Off: `pw:captions`, styled by the Single picture captions setting, 5.9; dimmed and disabled while there is no caption), then **Replace…**, set a little apart since it changes the picture itself. Choices are rows of joined buttons with the current one pressed.
- A centred or ordinary picture keeps Obsidian's own size (`|400`); the dialog has no width for it.
- Each change rewrites only the picture's embed, at once, as one undo step in the note, keeping the link and every other parameter (`changePicture`); Undo and Redo in the dialog are the note's own. Done, Close, Escape or a click outside leave the note as it is.
- Replace… saves a picture from the device into the vault, as the editor does, and swaps the link. Alignment, float width, shape and size stay; the caption and focus point describe the old picture and are dropped.
- Keyboard: Tab and Shift+Tab go round the dialog; the picture is a Tab stop for the arrow keys; Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z (or Ctrl+Y) undo and redo, except in the caption field.

### 6.9 Dragging a single picture (PAT-150)
- In Live Preview a single picture that Move up/down can move (6.7: alone on its line, not in a gallery, collage, list, quote, table or code block) shows a **drag grip** (Lucide `move`, the four-way arrow, named "Drag to move") as the first, left-most button in Obsidian's hover bar, before the Patchwork button, so it appears and hides with it. It is the same size as the bar's other buttons, with a hit target a little larger than the button. It goes with the Patchwork button: hidden with the "Patchwork button" setting, and not shown in a note with `patchwork: false` or on a picture sharing its line with text.
- Pressing the grip and moving the pointer a few pixels starts a drag; a press without moving does nothing. While dragging, a line in the accent colour with a dot at its start shows where the picture will land, a small faded copy of the picture follows the pointer, and the picture stays dimmed with a dashed outline in its place. No Obsidian tooltip stays up during the drag.
- Drop places are the gaps between blocks (paragraphs, galleries, pictures, lists, quotes, whole code blocks), before a heading, and after the last block. A place where the drop would change nothing, such as just above or below the picture, is not offered. The line goes to the place nearest the pointer, found from the editor's line heights, so it works for places off screen.
- Near the top or bottom edge of the note, the note scrolls, faster the nearer the edge. Escape cancels the drag and leaves the note as it was.
- Dropping moves only the picture's line, whole (caption and parameters included), with a blank line on each side, as one undo step; where it was, blank lines either side become one, lines that would otherwise become one gallery stay apart, and a `---` divider that would become the note's first line keeps a blank line above it, so it does not start the note's properties (PAT-213) (`dropTargets` and `dropPicture` in `src/core/drop.ts`, the same rule as Move up/down). The cursor goes to the start of the picture's line, as after Move up/down, and the editor has focus, so Cmd/Ctrl+Z undoes the drop at once. The view stays in its mode. Nothing happens if the note changed during the drag.
- Pointer events, so a mouse, a pen or a finger can drag; the grip sets `touch-action: none` so a touch drag does not scroll. Once dragging, the pointer is captured by the editor's own element, because scrolling the picture out of view lets CodeMirror remove the picture's element, grip included. Touch on a phone is checked in PAT-152. A still 0.8-second hold on iOS becomes a right-click, so a touch drag must move before then.

### 6.10 Dragging into and out of galleries (PAT-151)
- In Live Preview each picture of a gallery has the same drag grip in the top-right corner of its picture, clear of the gallery toolbar at the top left. It shows while the pointer is over that picture and is hidden in Reading view and in print. A press on it never opens the lightbox or the editor.
- While a dragged picture is over a gallery that can take it, the drop line stands upright in the gap between two pictures, or before the first or after the last, nearest the pointer. Where a gap falls at the end of one row and the start of the next, either edge shows it. Away from galleries the line runs across the note between blocks, as in 6.9.
- Dropping in a gap adds the picture's embed to the gallery's lines at that place, as one plain line (or, where two pictures share a line, inline between them), and removes it from where it was, as one undo step. A single picture joins the gallery; a gallery picture can be dragged to another gap of its own gallery (a reorder), into another gallery, or out between blocks, where it becomes a single picture on its own line. Its caption and parameters go with it. Gaps where nothing would change (either side of the picture in its own gallery) are not offered.
- Gaps are offered only where the picture would really join: not with galleries off. A dragged picture marked `pw:float`, `pw:center` or `pw:solo` joins as an ordinary picture: those parameters (with a float's width) are removed from its embed, and its caption, `pw:crop`, `pw:focus` and size stay (`embedForGallery` in `src/core/embedEdit.ts`, PAT-184). Dragging is a deliberate choice to put it in the gallery, and one undo puts it back. Set down between blocks, it keeps them. Collages take drops only as a whole (6.11).
- **Onto a single picture (PAT-184).** A dragged picture (on its own or from a gallery) can be dropped on top of a single picture to make a gallery of the two. Over the left half of the picture the drop line stands upright at its left edge and the dragged picture goes first; over the right half, at its right edge, and it goes second. In the top and bottom fifth of the picture (at most 24px) the pointer aims at the lines between blocks above and below instead, so those stay reachable. The dragged embed goes on its own line directly before or after the picture's line, with what kept it apart removed as above; text directly above or below the picture is set apart by a blank line, so the two form a paragraph of their own. Only single pictures that a drag could move (6.9) are targets, and never one marked `pw:float`, `pw:center` or `pw:solo`: the user did not touch that picture, so it keeps its alignment. Not offered with galleries off. One undo step (`dropTargets` and `dropPicture` in `src/core/drop.ts`).
- After a drop the picture's place stays where it was dropped on screen, so taking a tall picture out above it does not move the note under the pointer.

### 6.11 Dropping a picture onto a collage (PAT-156)
A collage changes its layout with its number of pictures, so a drop does not pick a place in it. Instead the editor opens on a draft with the picture added, and the user arranges it there.
- While a dragged picture (on its own or from a gallery) is over a collage that has a layout for one more picture, the whole collage is outlined in the accent colour, faintly tinted, with the label "Drop to add to the collage" in its middle, and no drop line shows. A collage that already holds as many pictures as the largest layout takes (9) is not a target, and the drag passes over it as over any block. A collage inside a code block or the frontmatter is never a target (`collageDropTargets` in `src/core/drop.ts`).
- Dropping writes nothing. It opens the collage's editor (6.3) on a draft of the collage with the picture added last and selected. A hand-picked layout that has no version for the new count switches to Auto, as when adding a picture in the editor. The draft has its own undo, like a new collage's (6.2).
- The draft's embed is the picture's, less what only a single picture uses: `pw:float`, `pw:center` and a pixel width go; caption, `pw:crop` and `pw:focus` stay (`embedForCollage` in `src/core/embedEdit.ts`).
- The footer shows **Cancel** and **Add to collage**, and under the preview: "The picture moves here when you add it. Cancel leaves it where it was." There is no Convert, Split or Move out. Cancel, Escape, Close and a click outside close it and leave the note unchanged, without asking.
- **Add to collage** writes the collage as the draft has it and removes the picture from where it was (its line, or its place in a gallery, by the same rules as 6.9 and 6.10), as one undo step of plain markdown (`moveIntoCollage` in `src/core/drop.ts`). If the user removed the dropped picture in the draft, it stays where it was and only the collage's other changes are written. Images added from the device in the draft are saved first, as for a new collage.
- If the note changed while the editor was open, Add writes nothing and a notice says the picture was not moved. If the note's tab closes, the draft is dropped with a notice.
- Dragging a picture out of a collage is not offered.

## 7. Architecture

- Obsidian plugin in TypeScript. Build with esbuild. No runtime dependencies.
- Approved dev dependencies: `esbuild`, `typescript`, `obsidian`, `@codemirror/state`, `@codemirror/view`, `@types/node`. Tests use Node's built-in runner if the installed Node can run TypeScript, otherwise `vitest`; this is confirmed with the user before installing. Anything else needs approval first.
- Output: `main.js`, `manifest.json`, `styles.css`.
- Reading view: a Markdown post-processor (`registerMarkdownPostProcessor`). Detects image-only paragraphs with 2 or more embeds, and `callout[data-callout^="collage"]`. Re-wraps the existing rendered `<img>` elements into a layout container. Do not clone images (keep Obsidian's resolved URLs and lazy loading).
- Live Preview: a CodeMirror 6 extension. Detect qualifying runs of consecutive image lines. Block decorations must be provided by a `StateField`, not a `ViewPlugin`. Replace the run with a block widget. It stays drawn while the cursor or a selection is in it, with an outline (the accent colour); only the run's own range counts, not the lines next to it. Its lines show only on request, until the cursor leaves the run: the toolbar's Source button, the command "Show the lines of the gallery at the cursor", or typing or deleting while the selection is inside the gallery (that keystroke shows the lines and changes nothing, so no hidden text is edited). Patchwork's own edits, from the editor dialog, a popover or the picture menu, are not typing: they apply at once and the gallery stays drawn (PAT-204). Enter on a selected gallery opens the editor. Up and Down stop on a gallery instead of jumping over it: from the line just above it the cursor lands at its start, from the line just below at its end; the next press moves on. A selection that reaches beyond the gallery edits as usual. Collages keep Obsidian's callout behaviour: the cursor entering one shows its lines (PAT-142). Source mode (the editor with Obsidian's `editorLivePreviewField` off) gets no galleries; switching modes rebuilds them.
- Live Preview collage: the spike (2026-11-29, Obsidian 1.15.1) showed Live Preview renders a callout as one block widget (`div.cm-embed-block.cm-callout`) containing Obsidian's normal `.callout` element. Collage is therefore CSS-only in both views: a grid on the callout content, with no widget of our own.
- Shared core: a layout module (pure functions: rows, template selection, crop-loss scoring, parameter parsing) with no DOM dependency, so it is unit-testable.
- Shared UI: lightbox, template picker, image suggester.
- Settings tab: gallery gap, corner radius, max per row, frame, frame colour and captions; collage gap, corner radius, height, frame, frame colour and captions; caption size in notes; lightbox; lightbox caption style; same-line detection, auto-gallery on/off (global), per-note override via frontmatter `patchwork: false`.
- Respect Obsidian's "strict line breaks" setting. Both modes produce a single paragraph for consecutive lines, so detection works on paragraph content (ignore `<br>` and whitespace text nodes between embeds). With strict line breaks on, Reading view cannot tell images on one line from images on separate lines, so any image-only paragraph of 2+ images qualifies there.
- Reading view post-processing sees image embeds as bare `span.internal-embed` elements before Obsidian renders them (the `<img>` appears later), so detection uses the embed's `src` and the layout waits for the image to load. A paragraph containing `pw:solo` images is rebuilt in source order: galleries for the runs, plain stacked images in between, spaced like the galleries. A paragraph whose pictures all stand alone (none forms a gallery) gets no extra spacing in either view: it is left as Obsidian draws it (PAT-123). Which pictures go where is a pure plan (`planParagraph` and `sharesLine` in `core/params.ts`), tested to keep every picture exactly once and in order, and to form the same galleries as Live Preview's detection for the same lines (PAT-120).
- Floated pictures: which pictures may float, the clamped width and the readable-line rule are pure functions in `src/core/`. Reading view floats the existing embed in place with CSS and never splits paragraphs; the blocks that end a wrap carry `clear: both`, which does nothing where nothing floats. Those rules apply only in a Reading view marked `patchwork-has-float`, a class `src/float/apply.ts` keeps on the view exactly while a floated picture is in it (and on the views of notes that embed it), so the stylesheet needs no `:has` to ask (PAT-144); paragraphs holding a picture and the boxes around tables are marked the same way when a section is drawn. Live Preview shows the picture as a block at its width and side, with no CSS float. The Patchwork button and the hint are added to Obsidian's own picture element by the same editor plugin; the edits the picture menu and commands make are pure functions too. Centred pictures (`pw:center`) are found by the same code, in the same places, and centred with a class on Obsidian's own picture element in both views.
- Height limit for single pictures: CSS only. A body class turns it on and a body variable holds the height; the rule skips pictures with a width (attribute or inline style), galleries, collages, floated pictures and anything marked as being in a note with `patchwork: false`. That mark is a class set by a post-processor on Reading view sections and by an editor attribute in Live Preview, from the note's frontmatter. The same mark lets a collage callout in such a note keep Obsidian's own box, icon and title (the CSS that hides them skips marked notes), and makes the collage renderer put back a drawn collage as stacked pictures. Turning a note off or on applies at once: Live Preview keeps a callout's element while its text is unchanged, so an editor extension redraws (or puts back) the note's collages when the frontmatter switch changes, and Reading view, which re-renders only changed sections, is re-rendered when the note's `patchwork` property changes.
- Never throw out of a post-processor or CM extension. Fail by leaving the default rendering.

## 8. Graceful degradation

| Situation | Behaviour |
|---|---|
| Plugin disabled | Consecutive images stack as normal. Collage shows as a normal callout with stacked images. No data loss. |
| Obsidian Publish / export without plugin | Same as disabled. |
| Image fails to load | Show a neutral placeholder cell, keep layout stable. |
| Template missing or invalid | Fall back to auto. |
| Floated picture without the plugin | Shown as an ordinary picture; `pw:float` becomes part of its alt text. |
| Centred picture without the plugin | Shown as an ordinary picture, against the theme's side; `pw:center` becomes part of its alt text. |
| Height limit without the plugin | Nothing to lose: it is a display setting, and pictures are drawn at Obsidian's full width. |
| Image count mismatch | Fall back to the nearest template. More than 9 images: the first 9 form the collage and the rest are shown as a gallery after it. |

## 9. Mobile

- Status: version 1.0 is desktop only (`isDesktopOnly: true`, decided 2026-12-04). Mobile is a goal for 1.1.0, turned on only after galleries, collages, the editor and the lightbox have been checked on a real phone (PAT-55). Until then nothing below is a shipped claim.
- Display of auto-gallery and collage must be first class. Layout and lightbox should work on iOS and Android.
- Editing on mobile: the insert command, layout change, and drag to swap or move, which works with a finger.
- Obsidian for iOS cannot run in the iOS Simulator. Phone and tablet widths are checked with Obsidian's mobile emulation and resized desktop windows, and this is stated plainly in every report. A real device test is the user's to do.

## 10. Performance and robustness

- Do not relayout on every scroll or keystroke. Observe only the affected blocks.
- Large images: rely on Obsidian's lazy loading, avoid decoding full-size images for layout (read natural dimensions from loaded elements only).
- Handle images added or removed while editing without flicker.
- Embed resize handles and the image context menu in Live Preview may interfere with the layout. Verify in the spike.

## 11. Testing

- Unit tests: row splitting, justified row heights (including the height cap), template parsing and validation, crop-loss scoring, parameter parsing.
- A test vault in the repo (`test-vault/`) with real travel photos of mixed aspect ratios (landscape, portrait, square, panorama). `Demo/` holds polished trip pages for screenshots; `Tests/` holds the deliberately awkward notes covering every case: 2 to 9 images, collage per template, mismatches, same-line images, blank-line opt-out, callout variants, links around images, text next to images, lists and callouts containing images, floated pictures (left, right, one after another, each block that ends a wrap, a narrow window, a long note for scroll stability), dark and light themes.
- The plugin build output is symlinked into `test-vault/.obsidian/plugins/patchwork/` and the plugin is enabled in that vault's `community-plugins.json`.
- Opening the test vault in Obsidian requires registering it in Obsidian's own config, which is outside the project, so it needs the user's approval. The user must also click "Trust author and enable plugins" once. A hot-reload plugin would be a download into the test vault and also needs approval; without it the plugin is reloaded manually.
- Visual checks by screenshot in Reading view and Live Preview at desktop, tablet and phone widths. Record before/after for any layout change. Anything that could not be verified is reported as such.
- `.gitignore`: `node_modules`, `main.js`, and the test vault's workspace files.

## 12. Milestones

1. **Scaffold.** Manifest, esbuild, symlink into test vault, test vault with sample images, `.gitignore`, first commit. Also a contact sheet of the default template set for review.
2. **Live Preview spike (done: go).** A throwaway prototype of the auto-gallery as a CM6 `StateField` block widget, plus a check of how callouts render in Live Preview. Report go/no-go on the widget approach before continuing.
3. **Layout core.** Pure functions and unit tests: justified rows, splitting, template data, crop-loss scoring.
4. **Collage rendering (Reading view and Live Preview).** Template CSS, callout chrome hidden, `focus` parameter, about 40 templates. Live Preview via CSS or widget depending on the spike.
5. **Lightbox.** Desktop and mobile gestures.
6. **Auto-gallery in Reading view.** Post-processor, rows, settings.
7. **Auto-gallery in Live Preview.** Productionise the spike: cursor-aware source reveal.
8. **Insert collage command and template picker.**
9. **Editing.** Change layout, swap or move by drag (mouse, finger or pen), focus point, per-note override.
10. **Polish.** Settings, PDF/print CSS (no picture is cut by a page break, 5.5), docs, README with screenshots, release checklist for the community directory (including the name re-check, and checking the plugin has no debug commands and writes no files of its own into the vault).

The user is asked to confirm after every milestone, and each milestone ends in a git commit. Nothing is pushed.

v2 candidates: adjustable dividers, `span`, reorder-to-minimise-crop.

After the first release: text wrap beside floated pictures (workstream "Text wrap beside pictures": PAT-63 spec, PAT-64 floating, PAT-65 alignment control).

## 13. Risks and open questions

- **Live Preview auto-gallery** was the riskiest part. The spike proved a `StateField` block widget works (rows render, clicking reveals the source, a blank line opts out). Still unchecked: light theme, narrow widths, resize handles, undo, long notes.
- **Obsidian internals change.** A forum thread reports an older image-grid CSS snippet broke when Obsidian changed how images are wrapped. Prefer public APIs, keep DOM assumptions few and isolated, and add a visual regression test notes file.
- **Auto-gallery surprises.** Any consecutive images now change appearance for the whole vault. Provide the global toggle, the blank-line opt-out, `pw:solo`, and per-note `patchwork: false`.
- **Prior art.** AutoGallery (GPL-3.0, row layouts, caption parameters), Figure Layouts, Image Rows and Wraps, Drag Image Auto Arrange, Photo Row Layout, Image Grid, Simple Gallery. Borrow ideas, do not copy code. Do not fork GPL code.
- **Decided (PAT-132):** images on the same line form a gallery by default; see 4.1.
- **Open, each to be settled by a spike** (ideas from AutoGallery, 2026-12-05):
  - Choosing a gallery's row split by hand (PAT-68): `pw:rows=1,3` on the first picture fixes the first rows; pictures it does not cover are laid out automatically, so an out-of-date list never hides one.
