# Patchwork: hero video

The README opens with a looping video of about 85 seconds, `docs/media/hero.webp`, built from six short screen recordings joined with title cards (PAT-200). This guide is the screenplay for those recordings, how to set up for them, and how the video is built from them.

The video must be an animated image (WebP) in an ordinary image link: that is the only form that plays by itself on GitHub, on the community site and in Obsidian's plugin browser.

## 1. Before recording

1. Run `node scripts/recording-setup.mjs`. It restores the six notes in `test-vault/Recording/`, puts two pictures in `recording/from-device/`, and switches the vault to Patchwork's default settings. The vault's own settings are kept and come back with `--done`.
2. Open `test-vault` in Obsidian, in dark mode with the default theme.
3. Collapse both sidebars. Leave the window at the size it is, and don't move or resize it until every clip is recorded.
4. Each note opens in Live Preview. If one opens in Reading view, press Cmd+E.

To retake a clip, run `node scripts/recording-setup.mjs` again: every note goes back to its starting state, and Obsidian shows the change within a few seconds.

## 2. Starting and stopping a recording

Record a fixed part of the screen, not the window. Patchwork's menus are native macOS menus, and a window recording can leave them out.

First time only:

1. Press Shift+Cmd+5. A toolbar appears at the bottom of the screen.
2. Click **Record Selected Portion** (the dotted rectangle with a small circle in its corner).
3. Drag the rectangle's handles so it covers the whole Obsidian window with a little margin. It does not need to be exact: the edit crops it.
4. Click **Options**. Under **Save to**, choose **Other Location…** and pick `recording/takes` in this repository. Set **Timer** to None and **Microphone** to None. Tick **Show Mouse Clicks** and **Remember Last Selection**.

For every clip:

1. Open the clip's note and check it against "You should see".
2. Press Shift+Cmd+5 and click **Record**. The rectangle is where you left it.
3. Wait two seconds, perform the steps, wait two seconds.
4. Stop with the stop button in the menu bar (a square in a circle), or press Cmd+Ctrl+Esc.

How to perform:

- Move the pointer at a steady, unhurried pace, and pause for a second after each step so the result can be seen.
- Between steps, rest the pointer in the margin beside the note, not over a picture.
- A slip is fine. Stop moving, wait two seconds and do the step again; the edit cuts the slip out. If the note is in a mess, reset it and start the clip again. The edit uses the last take of each clip.
- Record the clips in order. The files don't need renaming.

## 3. The clips

Open a note with Cmd+O and its name. All six are in the `Recording` folder.

### Clip 1: Drag to make a gallery

Note: **Huacachina and Arequipa**

You should see: the title, one line of text, a large photo of the lagoon, and the top of a second photo under it.

1. Move the pointer onto the second photo. A small bar appears in its top-right corner; its first button is a four-way arrow.
2. Drag the second photo by that arrow up over the right half of the lagoon photo. An upright line appears at the lagoon photo's right edge. Drop. The two photos become one row.
3. The tall photo of the dunes has moved up. Drag it by its arrow to the right end of the row, where an upright line appears, and drop. The row now holds three.
4. Do the same with the next photo, the white lane with geraniums. The row now holds four.
5. Do the same with the last photo, the cloister. The gallery becomes two rows: two photos above three.
6. Reorder: drag the cloister photo by the arrow in its top-right corner to the very start of the gallery, left of the lagoon photo, and drop. The rows rearrange, still two above three.

End on: the finished gallery, pointer in the margin.

The five pictures are landscape, landscape, portrait, portrait, landscape on purpose: in that order the rows come out the same at any column width from 840 to 960 pixels. Other orders change with the width.

### Clip 2: Add a collage

Note: **Six days in China**

You should see: the title, a paragraph, an empty line, and a second paragraph.

1. Click on the empty line between the two paragraphs.
2. Press Cmd+P, type `insert collage` and press Enter. The editor opens on an empty collage.
3. Click in **Search images** and type `china`.
4. Click three pictures in the list, in this order: the palace hall (`china-forbidden-hall`), the square (`china-tiananmen`) and the bronze tortoise (`china-turtle`). Each one appears in the collage as you click it.
5. Click **Add from your device…**. In the file window, press Shift+Cmd+G, type the path of `recording/from-device` in this repository and press Enter. Select both pictures and click Open. The collage now has five pictures. The edit cuts the file window out.
6. Under **Layout**, click three different layouts, pausing a second on each. Finish on the one you like best.
7. Drag one picture onto another to swap them.
8. Click **Insert** (it says **Insert collage** or **Insert gallery** since PAT-202; the video was recorded before).

End on: the collage in the note, between the two paragraphs.

### Clip 3: Crop, align and float

Note: **The bronze tortoise**

You should see: the title and a large photo of a bronze tortoise, with a signpost and a visitor's back at its right edge, and text starting under it.

The photo was chosen so that the crop has a reason: it takes the signpost and the visitor out of the picture (PAT-267).

Before recording, click in the text of the first paragraph, then scroll back to the top. The note opens with the cursor on the photo's own line, and that line keeps its height while the cursor is on it, which would leave a gap above the text.

1. Move the pointer onto the photo. In the bar in its top-right corner, click the Patchwork button (one tall panel beside two small ones), then **Edit picture…**.
2. Under **Shape**, click **3:4**. An upright frame appears on the photo, and cuts into the tortoise's shell.
3. Drag on the photo a little to the right, until the whole tortoise sits inside the frame and the signpost is outside it. The line at the bottom should say about 55% across.
4. Under **Alignment**, click **Right**. Behind the dialog, the text moves up beside the photo.
5. Under **Width**, click **40%**.
6. Click **Done**. The upright photo sits on the right with the text wrapping beside it.
7. Click at the end of the second paragraph, after "a signpost that was not going anywhere.", and type ` Cropped, nobody would know.` The new words wrap beside the photo too.

End on: the editor, with the text beside the cropped photo and the cursor after the new sentence. Don't switch to Reading view: the point of the clip is that the text wraps while you write.

### Clip 4: Make it yours

Note: **Five for the wall**

You should see: the title, one line of text, and a collage of five photos, two above three, all of it in view.

1. Move the pointer onto the collage. A toolbar appears in its top-left corner. Click its third button, **Settings** (the gear).
2. In the popover, drag **Gap** slowly to the right, to about 20.
3. Drag **Corner radius** slowly to the right, to about 20.
4. Set **Frame** to **Thick**.
5. Set **Frame colour** to **White**.
6. Set **Captions** to **Overlaid**.
7. Close the popover with its ✕.

End on: the restyled collage, pointer in the margin.

### Clip 5: Lightbox

Note: **Kruger from the car**

You should see: the title, one line of text, and a gallery of six photos in two rows.

1. Click the photo of the zebras, the third in the top row. It opens full size, with its caption and "3 / 6".
2. Press the right arrow key twice, a second apart, to reach the hornbill.
3. Scroll up slowly to zoom in on the bird, then press 0 to zoom back out.
4. Press Esc.

End on: the gallery, as it started.

### Clip 6: All plain markdown

Note: **Favourite frames**

You should see: the title, one line of text, a row of four photos, and a collage of three photos under it, all of it in view.

1. Press Cmd+P, type `source mode`, and press Enter on **Toggle Live Preview/Source mode**. The pictures become lines of text. Wait three seconds.
2. Do the same again. The pictures come back. Wait three seconds.
3. Press Cmd+P, type `patchwork turn`, and press Enter on **Patchwork: Turn on or off in this note**. The pictures are shown stacked, as Obsidian draws them. Wait three seconds.
4. Do the same again. The gallery and collage come back.

End on: the gallery and collage, as they started.

## 4. After recording

Run `node scripts/recording-setup.mjs --done` once the takes are checked. It resets the notes and puts the vault's own Patchwork settings back. The recordings stay in `recording/takes/`, which git ignores, as it does everything under `recording/`.

## 5. Building the video

Run `node scripts/hero-video.mjs`. It needs `ffmpeg`, `cwebp` and `webpmux` (`brew install ffmpeg webp`) and a Chromium-based browser for the cards, and takes about half a minute. It writes `docs/media/hero.webp`: the first listing slide, then each clip behind its title card, then a closing card.

- **The cards** are in `docs/media/hero/cards.html`, drawn at 960 by 640 in the style of the listing slides. Open the file in a browser to see them all.
- **The edit** is the `SHOW` list at the top of the script. For each clip it names the take, the part of the frame to keep, and the stretches of the take to keep, with the speed of each and how long to pause on its last frame. Times are seconds into the take, so a new take needs new times. Waiting and slips are left out. The system's file window in clip 2 is kept, because it shows what adding from your device means; it also shows the names in the Finder sidebar of whoever recorded it.
- **Pace.** Each action runs at or near its real speed, with a pause of about half a second on its result; only cursor travel and slow slider drags run faster. A first cut at about twice real speed was too fast to follow.
- **To check a change**, add `--mp4` to also get `recording/build/hero.mp4`, which a video player can step through.
- **Size.** The file is about 3 MB. Nearly all of it is the moments when most of the frame changes: a cut to a new view, a dragged picture, a scroll. Length, frame rate and quality change it little. Where a scroll would cost too much, the edit shows two stills instead.
- **Packing.** The script compares each frame with what is on screen and stores only the pixels that changed, or the whole frame when much of it changed. `img2webp` can do this too, but it leaves a faint ghost of the old view after a cut between two dark screens.

The script works from whatever is in `recording/takes/`, which is not in the repository, so the video can only be rebuilt on the machine that holds the takes. To change it later without them, record the clips again.
