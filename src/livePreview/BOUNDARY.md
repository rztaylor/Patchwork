# livePreview

CodeMirror integration for auto-galleries: the state field and block widget (Live Preview only; Source mode shows the lines), and showing source while the cursor is in a run. Also finds the pictures Obsidian draws that can float or be centred (`float.ts`): shows floated ones at their width and side, centres centred ones, gives each the Patchwork button and a floated one the hint, and opens the picture menu from that button. Marks the editor of a note with `patchwork: false` (`noteSwitch.ts`) so features drawn by CSS alone, such as the height limit and the collage callout's hidden box and title, skip it, and tells the plugin when a note is turned off or on so its collages are redrawn or put back.

- Not here: row layout (`gallery/`), parsing (`core/`), collage rendering (`collage/`).
- Depends on: `core/`, `gallery/`, `obsidian.ts` (resolving image links), `float/` for styling floated and centred pictures, and `ui/` only for the toolbar, `editBridge`, the Patchwork button and hint (`floatControls.ts`) and the picture menu (`pictureMenu.ts`).
