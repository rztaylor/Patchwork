# core

Pure logic: where a note's frontmatter ends (`frontmatter.ts`, the one place that decides it), embed and parameter parsing, the collage header line (`header.ts`, the only place that recognises or takes apart `> [!collage-…|…]`), row layout, a gallery's plan (`galleryPlan.ts`: its rows, cell shapes, print shares and caption bands, which the page and the Position view both use), template selection and a collage's geometry (template, overall shape and cell shapes, which the page and the editor preview both draw from `collageGeometry`) and the bands a collage prints in, which pictures can float and which float, the readable-line rule and the edit that floats the picture at the cursor (`float.ts`), focus and zoom maths, settings validation, lightbox caption placement and styling variables, picture frame variables (`frame.ts`), the one list of page-wide style variables and classes set on every window's body (`pageStyle.ts`), a note's own gallery settings read from its properties (`noteSettings.ts`), the text rewrites behind every edit, a new block's draft history and image stand-ins, and keyboard helpers (grid arrow moves, Tab order, the picture under the cursor, a picture's accessible name).

- Not here: DOM, Obsidian or CodeMirror calls, file access.
- Depends on: nothing outside `core/`.
- Tested in `test/`.
