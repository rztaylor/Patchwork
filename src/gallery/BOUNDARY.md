# gallery

Auto-gallery DOM: laying cells out as justified rows (`layout.ts`, for both views and a collage's extra pictures), the Reading view post-processor (`reading.ts`), and making a laid-out picture keyboard-focusable and named.

`embeds.ts` reads a picture Obsidian has drawn (its image, `pw:` parameters, caption, name, shape, place, whose it is, and what a collage embeds, in note order) and holds the selectors for Obsidian's embeds (with their hover bar), for a collage callout and for the editor around them. Use them from there; do not type a selector out elsewhere.

- Not here: row maths (`core/`), the Live Preview widget (`livePreview/`), collages (`collage/`).
- Depends on: `core/`, `dom.ts`.
- Used by: `collage/`, `float/`, `lightbox/`, `livePreview/`, `main.ts`, `ui/`.
