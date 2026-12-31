# Decisions

Product and design decisions, newest first. Each records what was decided, why, and what it rules out. Tickets are on the Flashheart board (project `PAT`).

## 2026-12-28: Text wraps beside a floated picture in Live Preview too (PAT-264)

- Decision: Live Preview wraps text beside a floated picture as Reading view does, and the dashed "Text wraps here" box is gone. This reverses the Live Preview part of PAT-63 and the hint of PAT-65. Asked for by the user on 2026-12-28.
- Why: we had ruled it out because a floated line has no height in the editor. The gogoga Image plugin (MIT; read for ideas, no code taken) shows that this can be worked with: the picture is raised above the lines after it, and a measured spacer stands where the wrap ends, so the editor's record of line heights stays true and clicks land where they should.
- Different from gogoga Image: Patchwork floats the picture Obsidian already draws instead of replacing it with a widget of its own, so Obsidian's buttons and menu stay. The settings stay in the picture's link (`pw:float`); no HTML comment is written below the picture.
- Cost: one more guarded use of an editor internal (`drawFrom`), so the picture is always drawn with the text beside it.

## 2026-12-26: One picture is inserted through the gallery editor, not a picker of its own (PAT-202)

- Decision: a new command, Insert images, opens the editor on an empty gallery draft. One image is inserted as an ordinary image line, two or more as a gallery, and the dialog names what will go in. Insert gallery accepts one image too. Collages keep their minimum of two. With galleries turned off, Insert images still works and says the images will show separately. Agreed with the user on 2026-12-23.
- Why: Obsidian has no way to pick one image already in the vault from thumbnails, and the editor's image list already did everything but insert fewer than two. A gallery of one is already just an image line in a note.
- Rules out: a lighter picker for one image, which would be cramped for several; renaming files or choosing folders while inserting, because Patchwork is not an attachment manager.

## 2026-12-12: Patchwork 1.1.0 needs Obsidian 1.13 or later (PAT-187)

- Decision: `minAppVersion` goes from `1.6.6` to `1.13.0` with 1.1.0. The settings tab only gives Obsidian setting definitions, so Settings search finds Patchwork's settings (PAT-95). The hand-drawn fallback for older versions is removed.
- Why: the community directory's scan reports a newer API than `minAppVersion` as an Error, and a release with errors cannot be installed until a later release fixes it. The scanner can't see a version fallback, and our own lint doesn't report the error. Keeping Settings search was worth more than supporting Obsidian older than 1.13.
- Effect: Obsidian offers 1.1.0 only to 1.13 or later; older installs keep 1.0.2 (its `versions.json` line stays `1.6.6`).
- Rules out: hiding newer APIs from the scanner, and dropping Settings search to keep 1.6.6.

## 2026-12-12: The next release is 1.1.0, still desktop only; mobile has no version number (PAT-176)

- Decision: the release after 1.0.2 is `1.1.0`. It adds features (dragging pictures, the Picture dialog, crop and captions on single pictures), which semver makes a minor release. It stays desktop only (`isDesktopOnly: true`). Phone, tablet and touch support follow in a later release, once the phone check (PAT-55) passes, and no version number is promised for it.
- Why: the entries of 2026-12-04 and 2026-12-07 kept `1.1.0` for turning on mobile, on the assumption that only fixes would ship before it. Features were ready first, and the phone check has not been done. The user first chose `1.0.3` to keep the promise, then `1.1.0` to keep semver.
- Changes: the README's Known limits, the facts and the marketing plan say "a later release" instead of "version 1.1". The 1.0.0 changelog entry keeps its wording, as history; the 1.1.0 notes say plainly that the release is still desktop only.
- Rules out: calling a feature release `1.0.3`, and holding the release until the phone check.

## 2026-12-11: A picture dropped on a collage opens the editor; nothing moves until Add (PAT-156)

- Decision: a collage is a drop target only as a whole. Dropping a picture on it opens the collage's editor on a draft with the picture added last; **Add to collage** moves the picture in, as one undo step, and Cancel, Escape or a click outside leave the note unchanged. A collage already at the largest layout's count (9) is not a target.
- Why: a collage's layout depends on how many pictures it holds, so a drop cannot show where the picture will land, as a gallery gap can. In the editor the user sees the new layout and can rearrange it before anything is written. Moving the picture only on Add means a cancelled drop needs no undo.
- Rules out, for now: choosing a cell while dragging, and dragging a picture out of a collage.

## 2026-12-11: Moving a picture is a drag, not a menu item (PAT-157)

- Decision: the picture menus (right-click, and the Patchwork button) no longer offer Move picture up/down, Move to start/end of gallery or Move out of gallery. Dragging the picture by its grip does each of these (PAT-150, PAT-151). They stay as commands, for the keyboard. The menu keeps Float, Centre, Width, Split, Join, Edit and Remove.
- Why: the user asked which menu items the drag and the Picture dialog had made pointless. A drag moves a picture anywhere in one go and shows where it lands, while the menu moves moved one block or one place per click. Join stays because a drag cannot make two single pictures into a new gallery, and Split because a drag cannot cut a gallery in two. The quick float choices stay though the Picture dialog has them, because they are one click.
- Rules out, for now: the Patchwork button opening the Picture dialog directly. Its menu still holds the one-click choices.
- Risk: on a phone, dragging is not yet checked (PAT-152); there the commands, or the editor, are the other way to move a picture.

## 2026-12-11: Single pictures are edited in the editor dialog and moved by dragging a grip (PAT-134)

- Decision: a single picture gets **Edit picture…** in its picture menu, which opens the editor dialog on that one picture. The dialog shows the picture large, with its focus point set by dragging, and a picture panel with Caption, Alignment, Width (when floated), Shape and Replace. The same panel edits the selected picture in the gallery and collage editor (PAT-148, PAT-149). Single pictures take `pw:crop` and `pw:focus` as gallery pictures do (PAT-147). A picture is moved by a grip in its hover bar: a drop line between blocks follows the pointer and the note auto-scrolls near its edges (PAT-150). Gallery gaps and collage cells become drop targets later (PAT-151). The menu keeps its quick choices; the dialog is for anything that needs a preview.
- Why: of three concepts mocked in PAT-134, the user chose the editor dialog (direction A) with the drag from "edit in place" (direction B). The dialog fits the rule of 2026-12-11: the menu holds one-click actions, the editor anything needing a preview. It also reuses the editor's preview and focus dragging. A throwaway prototype in Live Preview showed the drop line, auto-scroll, a plain-markdown move and one-step undo working with a mouse. Touch is checked on a phone in PAT-55.
- Rules out: handles for crop and width drawn on the picture in the note (direction B), which would sit over pictures Obsidian draws and clash with its resize corner. Also ruled out: a picture inspector pane in the sidebar with a mini-map for moving (direction C), and a free crop rectangle (`pw:crop=x,y,w,h`), because a shape plus a focus point keeps the subject framed when the shape changes.
- Still open: whether a centred picture gets a percentage width (`pw:center=60`) or keeps Obsidian's pixel size (PAT-149).

## 2026-12-11: Menus run from the smallest change to the largest, destructive last (PAT-141)

- Decision: every Patchwork menu and row of actions is ordered from small, related changes to larger ones, then opening the editor, and destructive actions last in their own section. The picture menu is: align and width (single pictures), move to start/end or up/down, Move out, Split, Join, Edit, Remove. The editor's picture row is: Shape, Position, Replace, Move out, Split here, then Remove behind a divider.
- Why: the user's rule. The likeliest, safest choices are nearest the pointer, and the one that removes something is the hardest to hit by accident.
- Also: "Take out of gallery" became "Move out of gallery" so it is not read as deleting.

## 2026-12-11: A gallery stays drawn in Live Preview; its lines show only on request (PAT-135, PAT-142)

- Decision: the cursor on the line next to a gallery, or in it, no longer shows its lines. A gallery with the cursor in it stays drawn and outlined; its lines show from the toolbar's Source button, a command, or a keystroke that would change it (which then changes nothing). Up and Down stop on a gallery.
- Why: in Live Preview a gallery's "source" is not text but a column of full-size pictures, which jumps the page and throws the writer out of the layout. Everything done there has a better route: the picture menu, the editor, or Source mode. The old one-line margin existed only so the arrow keys could reach a block widget (PAT-135).
- Rules out: showing the lines whenever the cursor is inside (option B), and keeping the margin.
- Not changed: collages, which follow Obsidian's own callout rule; changing that is a separate question. (Superseded 2026-12-31 by PAT-284: collages now do the same.)
- Also decided: no stepping between a gallery's pictures with Left and Right, and Backspace or Delete on an outlined gallery only show its lines. The right-click menu, the editor and the lines view already reach each picture, and a key that silently removes a picture is too easy to hit; removing one is a menu item (PAT-141).

## 2026-12-11: Single pictures are aligned and sized from the picture menu, opened by one Patchwork button (PAT-137)

- Decision: Float left, Centre, Float right and Don't float or centre, with the current choice ticked, and a Width submenu (25, 33, 40, 50% and any width written by hand) are in the picture menu. A single picture's hover bar has one Patchwork button that opens the same menu, instead of four alignment buttons. The "Alignment buttons" setting became "Patchwork button", with no migration. Where actions live is written into spec section 6: the menu for one-click actions on what was clicked, the editor for what needs a preview, hover controls as a visible way in, the popover for how a block looks. In Obsidian's right-click menu, Patchwork's items always sit in a Patchwork submenu, on gallery pictures too, for consistency and so it is clear they act on a Patchwork block (the user's call); Patchwork's own menus stay flat. This partly reverses PAT-65.
- Why: the four icons needed drawing to be understood, appeared on every picture, and had no width control, so widths were typed by hand. The menu names each choice, has room for widths, and uses public API apart from the one button. A visible button still shows that the menu exists, which right-click alone does not, and works on touch. Patchwork had about 55 downloads, so the setting was replaced outright.
- Rules out: keeping the four buttons beside the menu; a free width slider (the presets and hand-written widths cover it).

## 2026-12-11: Plugin menus may use a Patchwork submenu (PAT-136)

- Decision: when Patchwork's items in a right-click menu outgrow a few flat items, they may go in a "Patchwork" submenu, made with `MenuItem.setSubmenu()`. That method is in Obsidian (its own "Paragraph" and "Copy path" submenus use it) but not in `obsidian.d.ts`, so it is declared by module augmentation, never with an `any` cast.
- Why: a spike branch with the picture menu in a submenu was run through the community directory's Review branch on 2026-12-11. The scanner raised nothing about the submenu, only the findings main already has. On macOS it is drawn as a native submenu.
- Risk: it is not public API, so a future Obsidian could change it without notice, and the scanner's rules could change. Before using it, check that it exists at run time and fall back to flat items in our own section.
- Rules out: nothing. Whether a menu is flat or a submenu is a design choice for PAT-134. (Settled in PAT-137: always a submenu in Obsidian's menu.)

## 2026-12-11: A picture menu splits, joins and moves pictures; the editor gets Split here and Take out for galleries (PAT-133)

- Decision: right-clicking a picture in Live Preview adds Split, Take out, Join, Move up/down and Edit to Obsidian's own menu (Patchwork's own menu on a collage picture, whose menu is Obsidian's callout menu), with matching commands. The editor dialog offers Split here and Take out on gallery pictures, and closes after either. This revisits PAT-42.
- Why: grouping was controlled only by blank lines, which are invisible once pictures are drawn, and Live Preview has no way to move a picture. PAT-42's worry, a picture vanishing from the dialog, is met by closing the dialog with a notice instead of keeping it open on a block that changed shape. Adding to Obsidian's menus keeps its items, so nothing users already rely on is lost.
- Rules out: drag-and-drop of pictures in the note for now (concept design first, PAT-134); a Patchwork menu that replaces Obsidian's.

## 2026-12-10: Pictures on one line form a gallery by default, and existing users are switched over once (PAT-132)

- Decision: "Also images on one line" is on by default. Pictures with no space between them (`![[a.jpg]]![[b.jpg]]`) count as separate pictures. With the setting off, a line of several pictures stays as Obsidian draws it and splits the gallery around it, like a `pw:solo` picture, instead of stopping the whole paragraph from forming galleries. Settings saved before this change (no `settingsVersion`) are switched on once; the saved settings then carry version 2, so turning it off again sticks.
- Why: pictures dropped or pasted side by side were silently left as plain pictures, and one such line inside a block of picture lines cancelled the whole gallery with nothing to say why. Users who kept the old default never chose it, and saved settings cannot tell a choice from a default, so the user chose to switch everyone once. Pictures sharing a line with text are still never a gallery, so small inline images such as badges are not affected.
- Rules out: keeping the old default for existing users; requiring spaces between pictures on a line.

## 2026-12-07: The plugin id is `patchwork`, not `pthwk` (PAT-96)

- Decision: the plugin's id, which names its folder, its directory URL (`community.obsidian.md/plugins/patchwork`) and the prefix on its command ids, is `patchwork`. CSS classes and variables follow it (`patchwork-gallery`, `--patchwork-collage-gap`), as do data attributes (`data-patchwork-caption`). The `pw:` parameter prefix, the `patchwork-*` properties and the collage callout names are note syntax and do not change.
- Why: the id is seen rarely, in a shared URL, the plugin folder and theme authors' CSS, so being short buys nothing, and the full name is the easiest to recognise. `pthwk` was an abbreviation from the first scaffold with no recorded reason. Once released, a new id makes Obsidian treat the plugin as a new one and existing users stop getting updates, so it had to change before 1.0. No listed plugin's id or name contains "patchwork". Obsidian's rules (lowercase letters and hyphens, not containing "obsidian", not ending in "plugin") set no length limit.
- Rules out: `pthwk` and `patwk` (abbreviations with no benefit) and `pw` (cryptic, reads as "password", and a `pw-` CSS prefix is more likely to clash). The id does not need to match the `pw:` prefix, which is kept short because it is typed in every image link.

## 2026-12-07: The first release is 1.0.0; mobile arrives as 1.1.0 (PAT-5)

- Decision: Patchwork's first public release is `1.0.0`, desktop only. Bug fixes and dependency updates follow as patch releases (`1.0.1`). Turning on mobile once the phone check (PAT-55) passes is `1.1.0`.
- Why: the feature set is complete for a first release and was tested over the week before release, in the test vault's demo and test notes. The syntax users depend on, the `pw:` parameters, `patchwork-*` properties and collage layout names, is already kept compatible from version to version, which is what 1.0 promises under semver. `1.0.0` is a common first version in Obsidian's plugin directory, while `0.1.0` would read as a first experiment. Adding mobile changes no syntax, so it is a minor release, not a major one.
- Rules out: releasing on 0.x until mobile is tested (the earlier plan), and keeping 1.0 for the mobile release.

## 2026-12-06: The README is a homepage led by screenshots; the reference moves to a user guide (PAT-57)

- Decision: the README, which Obsidian's plugin browser shows as the listing page, is a product homepage: a short pitch, a hero screenshot of a real note, the install steps in one short paragraph, the plain markdown next to the gallery it makes, then a tour of features with one screenshot each (galleries, collages with the layout sheets, the editor, single pictures, settings, captions, the lightbox, working without the plugin, shown on and off side by side, narrow screens), quick start ending with a link to `docs/user/Guide.md`, a short syntax table and the known limits. The guide holds the full reference: where a new block goes, commands and keyboard use, every setting, parameter and property, collage rules and printing. Screenshots use the default theme, one theme per image: mostly dark, where photos stand out, with a few in light (text beside a picture, the settings popover, the note without the plugin) so readers see both. No GIFs for now (at most two later, where motion is the point). `scripts/readme-preview.mjs` copies the README and its images into the test vault, so it can be checked in Obsidian before pushing.
- Why: most readers are browsing plugins and decide in seconds from pictures; the reference made the README long and pushed the screenshots down. People who have installed the plugin follow one link to the guide. It is not known whether the plugin browser supports `<picture>` switching between light and dark, so each image has one theme. Obsidian renders the README as the plugin browser does, which GitHub does not: the preview caught an escaped pipe in a table that Obsidian shows literally.
- Rules out: a homepage with the full reference below it (too long for the plugin browser); the reference in `<details>` blocks (unverified in the plugin browser); the marketing plan's earlier manual-style outline with seven GIFs.

## 2026-12-05: A single picture can be centred, one picture at a time, with `pw:center` (PAT-70)

- Decision: `pw:center` in a picture's embed centres it in the column, in Reading view, Live Preview and print, at whatever size it already has. It applies where `pw:float` does (top-level single pictures, not in galleries, collages, lists, tables, callouts or links) and keeps the picture out of auto-galleries. A picture is floated or centred, not both: `pw:float` wins on screen, and the alignment control writes only one. The control gains a Centre button and its order becomes Left, Centre, Right, None; None now means "as Obsidian draws it" and removes both; its icon is the picture struck through, because a picture against the left edge read as one more position rather than as removing one. `pw:center` is written before a size, because Obsidian reads a size only from the last part after a pipe.
- Why: some good themes leave a picture narrower than the column against the left edge. A plugin-wide setting would change every note at once, and the author may want only some pictures in the middle; a parameter in the embed is plain markdown that survives without the plugin as alt text. Putting Centre between Left and Right matches the order of text alignment buttons, with None, which is not a position, at the end.
- Rules out: a plugin-wide centring setting; centring galleries or collages, which already fill the width; right-aligning a picture without text wrap.

## 2026-12-05: Tall single pictures are limited at display time, never by writing a size into the note (PAT-69)

- Decision: an opt-in setting draws a single picture with no size of its own no taller than a maximum height, keeping its shape, with CSS only. Any size the author or another plugin gave a picture wins. Centring is a separate choice made per picture (`pw:center`, PAT-70), not part of this setting.
- Why: a portrait at full column width pushes the text far down. Writing Obsidian's own width (`|333`) into each embed was considered: it survives without the plugin, but the width would be fixed once written, so a later change to the setting could not reach it, and the plugin could not tell its own widths from ones the author typed. Calculating at display time lets the setting change freely and stays out of the way of sizes set by hand or by other plugins. The earlier idea of giving each picture a width from its shape (PAT-66) was rejected because it would override Obsidian's own size controls.
- Rules out: writing pixel sizes into notes for this purpose (spec goal 2 stands); a plugin-wide centring setting.

## 2026-12-05: The alignment buttons join Obsidian's own hover bar on a picture; a hint marks where text will wrap (PAT-65)

- Decision: Left, None and Right sit first in Obsidian's hover bar on a Live Preview picture (with Zoom and Edit), not in a bar of Patchwork's own. Where that bar is missing, Patchwork makes one with the same classes in the same corner. A floated picture in Live Preview shows a dashed hint in the space beside it, and Obsidian's resize corner is hidden on a picture with `pw:float`. The buttons use icons drawn for Patchwork, a small picture beside lines of text, and the hint ends in a dimmed up arrow.
- Why: one bar in one corner, which appears and hides as Obsidian's does, is easier to find than two bars competing for the corner. The bar is not plugin API, so the fallback keeps the buttons working if Obsidian changes it. In Live Preview the space beside a floated picture is empty, so without the hint it is not clear what floating will do. The resize corner writes a pixel width that a floated picture ignores, so dragging it seemed to do nothing. No built-in icon shows a picture with text beside it; the alignment icons first tried read as aligning text. The arrow shows that the text below moves up into the empty space.
- Rules out: a separate Patchwork toolbar on single pictures; resizing a floated picture by dragging (a width control can follow, spec 6.6). (The four buttons were replaced by one Patchwork button and the picture menu on 2026-12-11, PAT-137.)

## 2026-12-05: A floated picture's width goes in the same parameter as its side (PAT-64)

- Decision: `pw:float=right,30` sets both side and width; the width is optional (`pw:float=right` uses the default). There is no separate `pw:width`.
- Why: a width means nothing on a picture that does not float, so a separate parameter could be left behind doing nothing. One parameter is one thing to learn, matches `pw:focus=x,y`, and is not confused with Obsidian's own pixel width (`|300`). The alignment control's None removes one parameter. Nothing had been released, so nothing breaks.
- Rules out: a general `pw:width` for pictures that do not float; sizing single pictures by shape (PAT-66) would need its own parameter.

## 2026-12-05: Text may wrap beside a single picture the author floats; collages never float (PAT-63)

- Decision: reverse the non-goal "no text flow around images" for one case. A single picture marked `pw:float=left|right` (see the entry above for its width), or set with an alignment control on the picture, floats at a percentage width and the text after it wraps, in Reading view and print. Nothing floats automatically. In Live Preview the picture shows at its width and side but text does not wrap. Spec 5.6 and 6.6; built by PAT-64 and PAT-65.
- Why: after reviewing AutoGallery, text beside a smaller picture is the one layout galleries and collages cannot give a travel or journal note. Keeping it opt-in keeps the promise that single images are untouched by default. AutoGallery found that wrapping in the editor breaks the cursor, so Live Preview does not wrap.
- Rules out: automatic floating of single pictures by their shape, floating galleries or collages (a collage small enough to wrap text beside it has pictures too small to enjoy; collages use the full width), two floated pictures side by side, and splitting Obsidian's paragraphs to float pictures (it needs Obsidian's private section list).
- Still open, each with a spike: per-note gallery settings in frontmatter (PAT-67), choosing a gallery's row split by hand (PAT-68). Sizing single pictures by shape (PAT-66) was rejected; see the PAT-69 entry above.

## 2026-12-04: The first release is desktop only; mobile follows after a phone check (PAT-5, PAT-55)

- Decision: version 1.0 sets `isDesktopOnly: true`, so Obsidian does not offer it on phones and tablets. Mobile is turned on in 1.1.0, once galleries, collages, the editor and the lightbox have been checked on a real phone (PAT-55). The README says so under Known limits, and its narrow-screen section talks about narrow panes, not phones.
- Why: Patchwork has only been checked at phone widths in desktop windows. There is no phone to test on at the moment, and the release should not wait for one. Shipping untested on phones risks a bad first impression with users who cannot easily report what went wrong.
- Rules out: listing mobile support in 1.0, or keeping `isDesktopOnly: false` with a warning in the README.

## 2026-12-04: Printing never cuts a picture, but a block may span pages (PAT-54)

- Decision: in print and PDF export a gallery or collage may continue on the next page, but only between rows: for a collage, at a line no picture spans. The heading or paragraph introducing a block stays with its first row. The earlier promise, "a gallery never splits across pages", is dropped.
- Why: a test print of all 49 layouts kept each block whole and cut no picture, but wasted pages and left 17 headings alone at the foot of a page, and a gallery taller than a page cannot be kept whole at all.
- Rules out: keeping every block on one page, and scaling a block down to fit a page.

## 2026-12-04: No user-defined collage layouts, and no layout export or import (PAT-17)

- Decision: collages use the built-in layouts only. There are no layout files in the plugin's data folder and no export or import in settings.
- Why: layout names are written into notes, so a note that names a user layout breaks on any other machine or without that file. A settled built-in set (49 layouts, PAT-18) already covers single-orientation sets, panoramas and bands, and Auto reshapes a collage to fit its pictures.
- Instead: new layouts can join the built-in set, under the next free letter, if there is demand. A released name is never renamed or reused.

## 2026-12-04: The editor has no "Open file" action for an image (PAT-41)

- Decision: not built, and removed from the spec.
- Why: the image can already be opened from its link in the note (Cmd/Ctrl-click in Live Preview) and from Obsidian's own right-click menu on images, which Patchwork does not override. Another button would crowd the editor's busiest row.

## 2026-12-04: The editor has no "Keep out of the gallery" action (PAT-42)

- Decision: not built, and removed from the spec.
- Why: keeping an image out of a gallery is already simple by hand: a blank line, or `pw:solo` on the embed, both in the README. In the editor the button would make the selected image vanish from the dialog and split or dissolve the gallery being edited, from an already busy action row.
- Later, if people ask: a gallery "Split here", like the collage one. (Superseded 2026-12-11 by PAT-133, which adds Split here and Take out.)
