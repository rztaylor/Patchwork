# lightbox

Full-screen viewer for gallery and collage images, one block at a time (a note embedded in a collage is not part of it): opening by click, by Enter or Space on a focused picture or from a list of pictures (the at-cursor command), navigation, zoom, swipe, caption, keeping Tab inside, following its note's tab to another window, and closing. A picture shown inverted in the note (Obsidian's `#invert`) is inverted here too. Plain DOM, no libraries.

- Not here: zoom and swipe maths (`core/zoom.ts`), deciding what gets laid out, moving the editor's cursor when a picture opens (`livePreview/`, handed in by `main.ts`).
- Depends on: `core/`, `gallery/` (reading a drawn picture), `dom.ts`.
- Used by: `main.ts`, `ui/` (the at-cursor command).
