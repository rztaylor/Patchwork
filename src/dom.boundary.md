# dom

Small DOM helpers shared by the Reading view, Live Preview and UI code (`dom.ts`): an element check that is right in popout windows, a div made in the document that shows a given element (so pictures moved into it are not fetched again), finding the window an element is in, and saying the pointer has left an element, or whatever it is over in one that is about to go (`hoverEnds`), so that its tooltip goes.

- Frames, timers and observers for something on the page are taken from that window (`windowOf`, `nextFrame`), not from the globals: the main window draws no frames while it is minimised, and a popout's note must not wait for it.
- What is made before it is on the page, or kept while its pane moves to another window, follows it there (`followWindow`, `watchChildren`).
- Not here: anything that needs Obsidian's API (`obsidian.ts`) or pure logic (`core/`).
- Depends on: nothing but the DOM.
- Used by: `collage/`, `float/`, `gallery/`, `lightbox/`, `livePreview/`, `main.ts`, `ui/`.
