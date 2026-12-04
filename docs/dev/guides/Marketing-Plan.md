# Patchwork: demo media and community listing plan

Status: draft, 2026-11-29. Nothing here is built yet.

## 1. What we are making

| Asset | Count | Where it is used |
|---|---|---|
| Animated GIFs | 7 (6 core, 1 optional) | README, release notes, the community listing |
| Static screenshots | 8 | README (between GIFs), the community listing |
| README | 1 | Shown in Obsidian's plugin browser and on GitHub |
| Listing entry | 1 | Pull request to `obsidianmd/obsidian-releases` |

Gaps found while surveying the repo, to close before submitting:

- There is no `README.md`. The plugin browser shows the README, so it is the real listing page.
- There is no `versions.json`, and `manifest.json` is at `0.0.1`.
- `test-vault/` is mostly untracked. The demo notes are the source for every shot, so commit them (without the stray `debug-*` files).
- The photos are real travel photos. Strip EXIF/GPS from every file under `test-vault/images` before they appear in GIFs or the repo.

## 2. Capture set-up (shared by every GIF)

**Vault and window**
- Use `test-vault`, a fresh copy per take so edits never pollute the demo notes. Reset with `git checkout`/`git clean` on `test-vault/Demo`, or a throwaway copy in the scratchpad.
- Theme: the default Obsidian theme, not Obsidianite. Reviewers and users will see the default. Record the hero GIF in light and dark, the rest in dark only.
- Window: fixed 1280x800 pt, both sidebars collapsed, a single pane, ribbon hidden, font size 16. The note is the only thing on screen. Hide the status bar.
- Content: Demo notes ("China", "Peru", "Highlights reel"). Make a scratch note, "Gallery demo", that starts empty for the build-up GIFs.

**Recording**
- Record the screen with `ffmpeg -f avfoundation -capture_cursor 1 -framerate 30`, then crop to the Obsidian window. This needs Screen Recording permission for the terminal that runs ffmpeg.
- Drive the app with the computer-use tools (`app_*`, background mode) from a written storyboard, so each take is repeatable and paced. Add 0.6 s holds after every state change so viewers can read it. If a step turns out to be flaky (drag, resize), fall back to doing that step by hand while ffmpeg records.
- Click highlights: macOS's built-in "Show mouse clicks" is not available, so rely on the visible cursor plus the UI's own hover states.

**Encoding** (script it as `scripts/make-gif.sh in.mp4 out.gif`)
- Trim to the storyboard, scale to 960 px wide, 15 fps, two-pass palette:
  `ffmpeg -i in.mp4 -vf "fps=15,scale=960:-1:flags=lanczos,palettegen=stats_mode=diff" p.png`
  then `paletteuse=dither=sierra2_4a:diff_mode=rectangle`.
- Photos band badly in 256 colours. Budget 2.5 MB per GIF. If one is over, shorten it first, drop to 12 fps second, and only then reduce width. Install `gifski` (`brew install gifski`) if the ffmpeg output looks poor: it is much better on photos. Neither `gifski` nor `gifsicle` is installed today.
- Also export an `.mp4` of each. GitHub renders those inline in issues and release notes, and they are 10x smaller.
- Output goes to `docs/media/` (not in the release zip). Loop forever, with a 1.5 s hold on the final frame.

## 3. GIF storyboards

Each is 6 to 12 seconds. Caption text is burned in as a small lower-third only where the UI does not explain itself.

### G1. Hero: from a pile of images to a gallery (10 s, light then dark)
1. Scratch note, eight `![[…]]` lines pasted in one go (show the raw text for 1 s in Source mode).
2. Switch to Live Preview: the lines become justified rows, every row flush to both edges.
3. Drag the pane splitter: rows reflow from 4 per row to 3 to 2 without a jump.
4. End on the finished note. This is also the poster frame.

### G2. Insert a collage (9 s)
1. Command palette, type "Insert collage".
2. The editor opens on an empty collage. Click five images in the tray; the count and layout strip follow.
3. Hover two layouts, choose "two large over three small".
4. Press Insert. The collage drops into the note, callout chrome hidden.

### G3. Edit a collage visually (12 s)
1. Hover the collage, click Edit in the toolbar. The editor dialog opens.
2. Drag one slot onto another: the two images swap.
3. Click the layout strip: switch template, images re-fill in order.
4. Select an image, "Position…": drag inside the frame to re-aim the crop on a face or a landmark. Show the thirds grid.
5. Done. Press Cmd+Z once: the whole edit undoes in one step (proves "writes plain markdown").

### G4. Gaps, corners and height (8 s)
1. Hover the collage, click the gear: the popover opens.
2. Drag Gap from 4 to 0 to 16 and back; the collage updates live.
3. Drag Corner radius from 0 to 24.
4. Drag Height from 1.0 to 1.6 and back.
5. Click the reset arrow on one value, then "Use plugin defaults": everything snaps back.
6. Split screen: show the callout header gaining `pw:gap=… pw:radius=…` as it happens. (This is the "stays in your note" selling point.)

### G5. Gallery settings (8 s)
1. Gear on an auto-gallery. The popover says it edits the plugin-wide defaults.
2. Max per row 4 → 2 → 4; gap and corners as in G4.
3. Switch to a second note: same settings are applied everywhere.

### G6. Lightbox (7 s)
1. Click an image in a gallery: opens fit to screen with caption.
2. Right arrow, right arrow, left arrow; scroll to zoom; drag to pan.
3. Escape closes. Repeat once on a collage image to show it navigates within that block.

### G7 (optional). Gallery to collage, and the plain-markdown fallback (9 s)
1. Editor dialog on a gallery: "Make this a collage" adds the callout wrapper.
2. Show Source mode: the markdown is ordinary lines and a callout header.
3. Disable Patchwork in community plugins: the same note still reads as stacked images in a normal callout. This is the strongest trust signal for "will my notes break".

## 4. Static screenshots

Size 1600x1000 px PNG (2x capture of a 800 pt-wide pane), cropped to the pane, no sidebars, under 600 KB each (`pngquant`).

| # | Shot | Note | Mode |
|---|---|---|---|
| S1 | China note: heading, text, an auto-gallery of six, a collage of five | The "looks good in a real note" shot. Listing banner. | Reading, light |
| S2 | Same note | Dark mode twin of S1 | Reading, dark |
| S3 | Layout strip showing the 5-image layouts | Shows the breadth of templates | New collage in the editor dialog |
| S4 | Editor dialog mid-drag with layout strip, image tray and Undo/Redo visible | Visual editing | Live Preview |
| S5 | Focus-point frame with thirds grid on a portrait crop | Why crops don't cut off faces | Live Preview |
| S6 | Settings popover open on a collage with an overridden value highlighted | Per-collage overrides | Live Preview |
| S7 | Settings, Community plugins, Patchwork tab | Plugin-wide defaults | Settings |
| S8 | Phone-width (390 px) render of the Highlights reel | Mobile support (`isDesktopOnly: false`) | Reading |

S1 is the first image in the README. S4 and S6 are the only ones that need the cursor visible.

## 5. Obsidian community listing

### 5.1 Directory entry (`community-plugins.json`)
```json
{
  "id": "pthwk",
  "name": "Patchwork",
  "author": "rztaylor",
  "description": "Lay out consecutive images as tidy rows, and build collages from templates, with a lightbox.",
  "repo": "rztaylor/Patchwork"
}
```
Constraints: the description is one sentence, ends with a full stop, is at most 250 characters, and does not start with "This plugin". The current manifest text fits. Confirm the repo path against the real GitHub remote before submitting.

### 5.2 Release checklist
- `manifest.json` version matches the git tag exactly (no leading `v`), e.g. `1.0.0`. Add `versions.json` mapping that version to `minAppVersion` (`1.6.6`).
- A GitHub release whose assets are `main.js`, `manifest.json` and `styles.css`.
- `LICENSE` (MIT, already present).
- Remove the `src/spike` folder and the `debug.ts` hooks from the build, or confirm they are inert in production.
- Run the plugin guidelines checklist: no `innerHTML`, no global `app`, commands without a default hotkey, sentence-case UI text, cleanup on unload.
- Verify the mobile claim on a real phone before keeping `isDesktopOnly: false`.

### 5.3 README outline
Use absolute `raw.githubusercontent.com` URLs for media, since relative paths do not resolve in the in-app plugin browser.

1. **Title and one-liner.** "Patchwork turns runs of images into tidy justified galleries and template-based collages. Plain markdown, nothing locked in."
2. **Hero GIF (G1)** and S1.
3. **Why**: three bullets
   - No syntax to learn: consecutive images become a gallery.
   - Collages are a normal callout, so without the plugin your notes still read fine.
   - Edit visually or in source; every edit is one undo step.
4. **Quick start**: paste images, or run "Insert collage" (G2).
5. **Galleries**: rules (consecutive lines, blank line opts out, `pw:solo`), max per row.
6. **Collages**: `[!collage]` auto, `[!collage-3b]` explicit, 39 templates across 2 to 9 images, auto-fit, more than 9 images spill into a gallery. S3.
7. **Edit visually** (G3, S4, S5): swap, replace, focus point, captions, layout strip, image tray, convert.
8. **Gaps, corners and height** (G4, G5, S6, S7): plugin-wide defaults, per-collage overrides stored in the header as `pw:gap`, `pw:radius`, `pw:height`.
9. **Lightbox** (G6): keys, zoom, captions.
10. **Syntax reference**: the `pw:` parameter table (`focus`, `crop`, `solo`) and the callout header options.
11. **Works without the plugin** (G7): what your notes look like if you uninstall.
12. **Mobile** (S8).
13. **Settings table**, **FAQ** (links, tables, one image, ordering), **Known limits** (not in tables; Live Preview top-level paragraphs only; linked images are left alone).
14. **Install** (community plugins, or manual copy of the three release files; BRAT for betas), **Feedback**, **Licence**.

### 5.4 Banner text for the PR and announcements
> Patchwork lays out consecutive images as justified galleries and builds collages from 39 templates, with a lightbox and a visual editor. Everything is stored as ordinary markdown, so your notes keep working without the plugin.

## 6. Order of work
1. Close the repo gaps in section 1 (README skeleton, `versions.json`, commit the demo vault, strip EXIF).
2. Script `make-gif.sh` and do one throwaway take of G1 to confirm capture, cropping and size.
3. Record S1 to S8 (cheapest, and they reveal rough edges in the UI before we film).
4. Record G1, G6, G2, G4, G5, G3, G7, fixing UI problems found as we go and re-recording only the affected GIFs.
5. Fill the README, tag `1.0.0`, publish the release, then open the directory PR.

Expect the GIFs to take most of the time: G3 and G4 need drag interactions that may need several takes.
