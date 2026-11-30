# Testing

- Default validation: `npm test` then `npm run build` (the build typechecks with `tsc --noEmit`).
- Unit tests in `test/*.test.ts` use `node --test`; they cover `src/core/` only. No Obsidian or DOM dependency.
- Manual checks use `test-vault/` (open it as an Obsidian vault, build with `npm run dev`, and link or copy `main.js`, `manifest.json`, `styles.css` into `test-vault/.obsidian/plugins/pthwk/`). Check light and dark, and widths of about 390, 768 and desktop.
- Not covered by automation: Live Preview integration, the editor dialog, the lightbox, mobile. Verify by hand before a release.
- CI: `.github/workflows/ci.yml` runs install, test and build on pull requests and pushes to `main`.
