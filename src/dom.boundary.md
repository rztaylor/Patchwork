# dom

Small DOM helpers shared by the Reading view, Live Preview and UI code (`dom.ts`): `isHTMLElement`, an element check that is right for elements in popout windows on every supported Obsidian version, and `divIn`, a div made in the document that shows a given element, so pictures moved into it are not fetched again. It is also the one place that finds the window an element is in, for whatever runs on a window's clock (the main window draws no frames while it is minimised, and a popout's note must not wait for it):

- `windowOf`: the window now. Take timers and observers from it, never from the globals.
- `nextFrame`: one frame of that window, cancelled in the same one.
- `followWindow`: keeps something running through a move to another window. Needed for anything made before it is on the page (Reading view makes every section in the main window's document) or kept while its pane is moved. `watchChildren` is a mutation observer kept that way.
  It rests on Obsidian's `onWindowMigrated`, which works by a 0.01 s CSS animation of the followed element's `outline-color`, run each time the element comes into a page. So never follow an element that can have an outline (it would flash: a Live Preview gallery follows the editor's scroller instead), and expect no word of a move where a theme or snippet turns every animation off.

- Not here: anything that needs Obsidian's API (that is `obsidian.ts`) or pure logic (`core/`).
- Depends on: the DOM only. Used by `collage/`, `float/`, `gallery/`, `livePreview/`, `ui/` and `main.ts`.
