# lightbox

Full-screen viewer for gallery and collage images: opening by click, by Enter on a focused picture or from a list of pictures (the at-cursor command), navigation, zoom, swipe, caption, keeping Tab inside, and closing. A picture shown inverted in the note (Obsidian's `#invert`) is inverted here too.

- Not here: zoom and swipe maths (`core/zoom.ts`), deciding what gets laid out.
- Depends on: `core/`, and `gallery/embeds.ts` for a drawn picture's caption. Plain DOM, no libraries.
