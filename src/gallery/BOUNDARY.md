# gallery

Auto-gallery DOM: mounting justified rows (shared by both views; given only a gallery's own settings, `GalleryRowSettings`), the Reading view post-processor, making a laid-out picture keyboard-focusable and named (also used by collages), and reading a picture Obsidian has drawn (`embeds.ts`: is it an image embed, its <img>, `pw:` parameters, caption, name, shape, its place in note order where a collage draws it elsewhere, and whether it belongs to a block or to a note the block embeds), which galleries, floats, collages and the lightbox all use. `embeds.ts` also holds the selectors for Obsidian's drawn embeds and for a collage callout (`IMAGE_EMBED`, `EMBED`, `MEDIA_EMBEDS`, `COLLAGE_CALLOUT`): every other file imports them rather than typing them out.

- Not here: row maths (`core/`), the Live Preview widget (`livePreview/`), collages (`collage/`).
- Depends on: `core/`, `dom.ts`.
