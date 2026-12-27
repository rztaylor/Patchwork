# gallery

Auto-gallery DOM: laying cells out as justified rows (`layout.ts`, for both views and a collage's extra pictures), the Reading view post-processor (`reading.ts`), and making a laid-out picture keyboard-focusable and named.

`embeds.ts` is the one place that reads a picture Obsidian has drawn (its image, `pw:` parameters, caption, name, shape, place and whose it is) and holds the selectors for Obsidian's embeds and for a collage callout. Every other file imports them rather than typing them out.

- Not here: row maths (`core/`), the Live Preview widget (`livePreview/`), collages (`collage/`).
- Depends on: `core/`, `dom.ts`.
- Used by: `collage/`, `float/`, `lightbox/`, `livePreview/`, `main.ts`, `ui/`.
