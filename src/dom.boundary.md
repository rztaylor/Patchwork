# dom

Small DOM helpers shared by the Reading view, Live Preview and UI code (`dom.ts`): `isHTMLElement`, an element check that is right for elements in popout windows on every supported Obsidian version, and `divIn`, a div made in the document that shows a given element, so pictures moved into it are not fetched again.

- Not here: anything that needs Obsidian's API (that is `obsidian.ts`) or pure logic (`core/`).
- Depends on: the DOM only. Used by `collage/`, `float/`, `gallery/` and `ui/`.
