# ui

User controls: toolbar, editor dialog, drag handling, settings popover and tab, Insert collage, and saving new images to the vault.

- Not here: text rewriting rules (`core/edit.ts`); the page rendering of blocks (`gallery/`, `collage/`).
- Note edits are single editor transactions built from `core/` helpers.
- Depends on: `core/`, `gallery/` (previews), and the plugin type from `main.ts`.
- Renderers reach the UI through `editBridge` and `toolbar` only.
