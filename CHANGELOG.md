# Changelog

All notable changes are recorded here. Format follows Keep a Changelog.

## [Unreleased]

## [1.3.2] - 2026-12-31

### Changed
- **A collage stays drawn when the cursor reaches it.** In Live Preview, moving into a collage used to replace it with its text. Like a gallery, it now shows an outline instead: press Enter to edit it, or Up or Down to move on. To see its text, use **Edit source** on its toolbar, or start typing. The command **Show the lines of the gallery at the cursor** now works on collages too, and its name says so.

### Fixed
- **You can write on after a gallery at the end of a note.** When a gallery or collage was the last thing in a note, the cursor could not get past it. Down now adds a line below it for you to write on.
- **The keyboard works again after you close the editor.** Closing the editor or the Picture dialog left the arrow keys and typing doing nothing until you clicked in the note. The cursor is now back where it was.

## [1.3.1] - 2026-12-28

### Changed
- **The directory should no longer say that Patchwork makes network calls.** Obsidian's community directory listed four for 1.3.0. Patchwork makes none: the most likely cause is a piece of its own drawing code that had the same name as one of Obsidian's network functions. It now has another name. Nothing changes in how Patchwork works.

## [1.3.0] - 2026-12-28

Text now wraps beside a floated picture while you write, not only when you read. Adding pictures is quicker too: a new command lets you choose them from thumbnails or bring in new ones from your device, and you can type a file name the moment it opens.

This release also fixes many faults, including several where Patchwork could change the wrong picture or lose words you had written.

Patchwork is up to date with Obsidian 1.16: the fixes for it arrived in 1.2.1.

### Added
- **Insert images: choose pictures from thumbnails.** The new **Insert images** command shows thumbnails of the pictures already in your vault. Click the ones you want, or bring in new ones from your device. One picture goes into the note on its own; two or more go in as a gallery. It works when you have turned galleries off in Settings too: the pictures then go in one under another.
- **Start typing to find a picture.** Insert images, Insert gallery and Insert collage open with the cursor in the search box, so you can type part of a file name straight away.

### Changed
- **Text wraps beside a floated picture while you write.** Live Preview used to keep the text below the picture, with a dashed box where it would wrap in Reading view. It now wraps there too, ending at the same headings, pictures and blocks, and you can click, select and type beside the picture as usual. Nothing in your notes changes.
- **Insert gallery works with a single picture.** It used to need at least two. A single picture now goes into the note on its own. The editor's title and its Insert button tell you what you are about to add: an image, a gallery or a collage. A collage still needs at least two pictures.
- **Arrow keys move a picture's position in even steps.** In the editor's Position view, each press now moves it by 1% of the picture, or by 10% with Shift, as in the Picture dialog.
- **The height limit applies only to notes open in a tab and to printing.** Hover previews and canvas cards no longer follow it.

### Fixed
- **Removing a picture from a collage keeps your words.** Taking a picture out of a collage of two also deleted the collage's title and any text written inside it. A collage with a title or text now stays a collage, with one picture.
- **A new collage made from an old one keeps its title.** If you selected a collage with a title and inserted a new one from all its pictures, the title was deleted. The new collage now takes it over. A gallery has no title, so there the title stays behind in the note.
- **A broken picture link no longer costs you the text after it.** If a link in a collage was missing its closing brackets, Patchwork took everything up to the next picture as one picture. Removing that picture deleted the words between.
- **A picture you leave out of a new collage stays in its list item.** If it shared a line with a picture that went into the collage, it lost its indentation, and the rest of the list item turned into code.
- **A collage's picture menu acts on the picture you right-clicked.** If a picture file was missing, or the collage had more than nine pictures, Remove and the other actions could change a different picture.
- **A collage inside an embedded note no longer changes the note around it.** In Live Preview, its menu and toolbar acted on the outer note. Such a collage now has no Patchwork menu or toolbar: open its own note to change it.
- **An open canvas keeps working when Patchwork is updated or turned on.** Collages in some of its cards stayed plain, no longer followed the card's width, or had buttons that did nothing, until you opened the canvas again.
- **Notes on an open canvas follow your settings.** Changing a setting, or turning Patchwork off in a note, showed on its card only after you opened the canvas again. Cards now change at once.
- **The editor works fully on canvas cards.** Undo and Redo did nothing there. Pictures were looked up and saved as if the note were at the top of your vault, and a gallery's settings could not be changed. All of this now works as it does in a tab.
- **Patchwork tells you when a gallery's settings can't be saved.** If the note's properties had a mistake in them, nothing was saved and nothing said so. Now a message explains why, and the settings show what is really saved.
- **Turning Patchwork on no longer leaves a large gap below a gallery.** In a note open in Reading view, the text below the gallery was out of sight until you scrolled past the gap.
- **A callout with a collage inside it has its edit button again.** In Live Preview, pointing at a note, tip or other callout showed neither Obsidian's edit button nor its outline if there was a collage in it, or in a note embedded in it.
- **The Picture dialog stays on the picture you opened.** If the note changed while it was open, as when Obsidian Sync brought in an edit, it could switch to a picture nearby. A caption you were typing was saved there, and so was your next change. Its own Undo could do the same. It now follows your picture, and closes if it can't tell which one is yours.
- **Undo in the editor stays on the gallery or collage you opened.** If another one in the note held the same pictures, the editor could switch to it after Undo, and your next change went there. If the editor can't tell which one is yours, it now closes.
- **A picture in a collage's title is no longer lost.** Converting the collage to a gallery removed it along with the title. It now becomes part of the gallery. The same goes for the title of a second collage joined to the first, whose picture could also vanish when you edited the collage.
- **Changing a collage's settings keeps the other words in its first line.** Words Patchwork doesn't know, such as one your own CSS snippet uses, were removed. They are now left as you wrote them.
- **The editor no longer interrupts a drag or a caption.** When a thumbnail loaded or the note changed elsewhere, the editor redrew itself while you were working. A half-typed caption could be saved, even on the wrong picture. The editor now waits until you have finished.
- **Images you add in the editor go where you meant them to.** A change made while they were being saved could put them in place of a different picture.
- **Undo right after moving a picture's position takes back only that move.** Pressed quickly after an arrow key, it also undid the change before. Replacing a picture in the Picture dialog no longer gives the new picture a position you had just set for the old one.
- **A collage's settings open under its gear when you use the command.** "Show the settings of the gallery or collage at the cursor" could open them on top of the pictures you were adjusting.
- **Resetting a collage's height with the keyboard keeps your place in the editor.** The focus jumped to the reset arrow for captions, so pressing Enter again reset those too. After a height reset, Fit to pictures or Use layout's shape, it is now on the Height slider.
- **You can reach every setting in a low window.** The settings popover ran off the bottom of a low window or a small canvas card. It now scrolls.
- **You can see which frame colour the keyboard is on.** In the settings popover, a colour turned square when you reached it with Tab, and the chosen one hardly changed. Colours now stay round, and the chosen one gets a second ring around it.
- **Screen readers can tell the settings apart.** The sliders for gap, corner radius and height were all read out as just "slider". Each is now read with its name. The editor's Position view now says what it is too, and where the picture's focus point is.
- **Moving the first picture in a note no longer hides the rest of it.** If a note began with a picture followed by a divider line (`---`), moving that picture further down left the divider as the note's first line. Obsidian then mistook the text below it for the note's properties and showed it as plain text, without pictures. The divider now stays a divider, and the note looks as it should.
- **Dragging a gallery picture no longer offers the place it is already in.** In a gallery whose pictures share one line of the note, dragging the first or last picture could show the drop marker right beside the picture itself. Dropping there moved nothing. The marker now appears only where dropping moves the picture.
- **An image file dropped on a gallery picture in the editor is added beside it.** It used to take that picture's place. Dropped on a collage picture, it still replaces it.
- **A button no longer has two hover texts.** Buttons on the toolbar, in the editor and in the settings could show both Obsidian's tooltip and a second one from the system. Each now has only one.
- **A picture's tooltip is out of the way while you drag it in the editor.** It stayed over the picture's old place until you dropped it. The Picture dialog had the same fault while you dragged to choose what stays in view.
- **A video in a collage is no longer hidden.** In a collage of two or more pictures, a video, sound file or PDF disappeared from the page, though it was still in the note. It now shows below the pictures.
- **Collages take the right shape when their pictures load slowly.** In Live Preview, such a collage could keep the shape it started with and ignore the position you had chosen for a picture.
- **Collages of web pictures show properly in embedded notes.** They appeared as a stack of full-size pictures, and a collage mixing web pictures with your own could make the whole embedded note disappear.
- **Galleries keep up with your picture files.** In Live Preview, a gallery now redraws when one of its pictures arrives, moves, is replaced or is deleted. It used to stay out of date until you edited the note.
- **Pictures from the web show in galleries while you edit.** In Live Preview, a gallery picture with a web address was an empty grey box, though Reading view showed it. The gallery and collage editor and the Picture dialog now show such pictures too, and Insert gallery and Insert collage take them from the text you select.
- **Galleries and dialogs work in a popout window while the main window is minimised.** Galleries there could stay blank, and the editor went on showing the old state after a change.
- **Adding or moving a picture near a list leaves the list whole.** A picture inserted at a bullet with others under it went between them, and the bullets below could turn into a block of code. The same could happen when you moved a picture past a numbered step with more than one paragraph. It now goes after the whole item.
- **Pictures in code or under a list item are no longer drawn as a gallery in Live Preview.** Inserting a gallery or collage from selected text now leaves image links in code alone too.
- **Pictures with `^` or `?` in the file name form galleries.** They were left out, though Obsidian shows them, and were missing from the editor's image list.
- **Pictures with uneven brackets in the name are drawn after you insert them.** In a vault that uses markdown links, a picture such as `a((1)).jpg` was not drawn once inserted.
- **The lightbox shows only the pictures of the collage you clicked.** It also stepped through the pictures of a note embedded in the collage, and counted a picture written in the collage's title, which is hidden.
- **Opening the lightbox with a command includes pictures from the web.** "Show the gallery or collage at the cursor in the image viewer" left them out, though clicking a picture showed them.
- **The lightbox skips a missing picture in a gallery you are editing.** In Live Preview, clicking a picture also stepped through an empty page for each picture whose file was missing, and counted it.
- **A picture marked `#invert` no longer gets its file name as a caption.** Without a caption of its own, such a picture showed text like "diagram.png > invert" in the lightbox, and over or under the picture where captions show in the note.
- **The height limit leaves small images alone.** With the limit on, small images sized by a theme, a snippet or another plugin, such as emoji and avatars, were drawn too large.
- **Split and Move out no longer say they worked when the note had closed.** You now see only that the change was not saved.
- **The editor follows its note to another window.** If you moved a tab to another window while the editor or the Picture dialog was open, the dialog stayed behind, and closing that window hid it while it was still open. It now moves with the note, and keeps what you were doing.
- **A change you just made is saved when its tab closes or goes to Reading view.** A caption you were typing in the editor or the Picture dialog, or a position you had just moved with the arrow keys, was lost if you closed the tab or its window straight away, switched to Reading view, opened another note in the tab, or quit Obsidian. It now goes into the note. If it can't be saved, Patchwork still says so, except while quitting.
- **A button's tooltip no longer stays behind.** Closing the editor, the Picture dialog, a settings popover or, in a separate window, the lightbox with Escape while the mouse was on one of its buttons left the button's tooltip on the page.
- **The lightbox follows its note to another window.** If you moved a tab to another window with the lightbox open, it stayed behind in the old one. It now moves with the note and shows the same picture.
- **Move out in the editor keeps the picture apart from the text below.** With a heading, list or quote right under the gallery, it left no blank line between them.
- **Floated pictures have the same corners while you edit as when you read.** Live Preview ignored the gallery corner radius on them.
- **A caption shown on a single picture sits on the picture's edge in Live Preview.** It hung a few pixels below.

## [1.2.1] - 2026-12-24

### Fixed
- **Collages line up with galleries again on Obsidian 1.16.** Obsidian 1.16 restyled callouts, which pushed every collage 8 pixels down, so a collage had more space above it than a gallery. The space is the same again.
- **Slider handles are easy to see in light mode on Obsidian 1.16.** In the settings popover and the editor, the handles had become white on white with almost no edge. They have a clear grey edge again. A slider reached with the keyboard shows one focus outline, around the whole slider.
- **A picture marked `#invert` no longer leaves a blank space in a gallery.** Obsidian 1.16 lets you write `![[diagram.png#invert]]` to invert a picture in dark mode. In Live Preview such a picture was an empty cell in a gallery, and a broken thumbnail in the editor, as was any picture whose link ended in `#…`. It now shows, and is inverted in dark mode in the gallery, the editor, the Picture dialog and the lightbox, as Obsidian does elsewhere.
- **Patchwork is above Delete image in a picture's menu again on Obsidian 1.16.** Right-clicking a single or floated picture showed Patchwork as the last entry, below Delete image. It is back above it.

## [1.2.0] - 2026-12-23

### Added
- **Browse and sort every image in your vault from the editor.** The image list in the gallery and collage editor used to stop at the 60 most recently changed images. It now loads more as you scroll. A new **Sort** button orders it by file name, modified time or created time, either way round, and remembers your choice.

### Fixed
- **The first change to a gallery is no longer lost.** In Live Preview, with the text cursor in a gallery, the first change made from its editor or the picture menu did nothing, and the gallery turned into lines of text. The change now applies at once and the gallery stays drawn.
- **A cropped picture shows the part you chose in Reading view too.** A single picture with a crop and a chosen position could show its middle instead, in Reading view and PDF export. Both now match Live Preview.
- **A caption bar no longer darkens the frame.** In galleries and collages with a frame and captions over the pictures, the bar dimmed the lower part of the frame. It now sits inside the frame.

## [1.1.2] - 2026-12-21

### Fixed
- **A gallery no longer stays blank when its note opens.** In Reading view a gallery could now and then keep its space but show no pictures until the pane changed width, most often in a note opened before. It now always appears.

## [1.1.1] - 2026-12-13

### Fixed
- **A short gallery row on a wide page is no longer zoomed in.** A row held at the height limit used to be stretched across the whole page, so on a wide page (Readable line length off, or a theme with a wide canvas) one or two pictures lost a large part of themselves. Now such a row crops each picture by a tenth of its height at most, and is narrower than the page and centred when that is not enough. Rows on a normal-width page look as before.
- **Closing the image viewer keeps your place in the note.** In Live Preview, closing it with Escape, the Close button or a click on the background could jump the note to wherever the text cursor was, for example the end of the note. The note now stays where it was. Clicking a picture moves the text cursor just outside its gallery or collage, so typing after you close the viewer goes in next to the pictures.

## [1.1.0] - 2026-12-12

This release is about working with pictures where they are, in the note. Drag a picture to move it, into a gallery or onto a collage; edit a single picture in a dialog of its own; and keep writing next to a gallery without it falling apart into full-size pictures.

Still desktop only. Phones and tablets follow in a later release, once Patchwork has been checked on real devices.

**Patchwork 1.1.0 needs Obsidian 1.13 or later.** On an older Obsidian, Patchwork stays at 1.0.2 until you update Obsidian.

### Added
- **Drag pictures where you want them.** In Live Preview every picture has a four-way arrow: in a single picture's hover bar, and in the top-right corner of each gallery picture. Drag by it to move the picture anywhere in the note, with a line showing where it will land. Drop it in a gap in a gallery to add it there, drag a gallery picture to reorder it, move it to another gallery or take it out on its own. Drop a picture on another picture to make a gallery of the two, first or second by which half you drop on; a floated or centred picture joins a gallery as an ordinary picture. Drop it on a collage and the collage's editor opens with the picture added, to arrange before you choose **Add to collage**. Escape cancels, and each move is plain markdown and one undo step.
- **A Picture dialog for single pictures.** **Edit picture…** in a single picture's menu, or the command **Edit the picture at the cursor**, shows the picture with a crop frame you drag to choose what stays in view, beside its alignment, width, shape, caption and Replace.
- **Crop a single picture to a shape**, as gallery pictures already could: pick a shape in the Picture dialog, or write `pw:crop=1:1`, with `pw:focus` for the point kept in view. It works with floated and centred pictures and the height limit. Obsidian without Patchwork shows the whole picture.
- **A single picture's caption can show in the note**, under the picture or over it: **Show caption** in the Picture dialog, or `pw:captions`. The new **Single picture captions** setting chooses underneath or overlaid.
- **A Patchwork menu on right-click.** Right-click a picture in Live Preview and, under Obsidian's own items, a **Patchwork** submenu splits a gallery or collage before that picture, joins it with the pictures above or below, opens the editor, or removes the picture from its gallery or collage (the file stays in your vault). A single picture's menu floats or centres it and sets a floated picture's width (25%, 33%, 40% or 50%), so the width no longer has to be typed.
- The editor offers **Split here** and **Move out** for gallery pictures.
- Commands for the picture at the cursor, for the keyboard: split, join, move up or down, move to the start or end of its gallery, and move out of its gallery.
- Patchwork's settings show up when you search Settings, for example for "gap" or "caption". Settings that exist for both galleries and collages are now named for each (Gallery gap, Collage gap, and so on).

### Changed
- **Galleries stay drawn while you write.** A gallery in Live Preview no longer turns into a column of full-size pictures when you write next to it or move the cursor into it. With the cursor in it, it is outlined: **Enter** opens the editor, and typing or the toolbar's **Edit source** button shows its lines. Up and Down stop on a gallery instead of jumping over it. New command: **Show the lines of the gallery at the cursor**.
- **Pictures on the same line form a gallery by default**, with or without spaces between them, so pictures dropped in side by side are laid out without changing a setting. If you had **Also images on one line** off, it is switched on once after the update; turn it off again in Settings and it stays off. With it off, such a line stays as drawn and splits the gallery around it, instead of stopping the pictures around it from forming a gallery.
- **One Patchwork button replaces the four alignment buttons** in a single picture's hover bar. It opens the picture's menu. The **Alignment buttons** setting is now **Patchwork button**; if you had turned it off, turn the new one off again. Notes need no change.
- In the editor, clicking a picture only selects it. Clicking a second picture used to swap the two, which happened by mistake; rearrange by dragging, or with Alt and the left or right arrow.
- The editor's title and footer match the Picture dialog's, and hovering a gallery or collage shows only Patchwork's toolbar, set inside the first picture.

### Fixed
- In the lightbox, a double-click zooms in and out again: a click on the picture no longer closes it.
- 12 smaller fixes, in the lightbox, the editor, collages written inside code blocks, pictures with a size, where a picture may float, and a floated picture jumping aside when you open a note at its heading.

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
