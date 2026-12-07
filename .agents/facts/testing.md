# Testing

- Default validation: `npm test` then `npm run build` (the build typechecks with `tsc --noEmit`).
- Unit tests in `test/*.test.ts` use `node --test`; they cover `src/core/` only. No Obsidian or DOM dependency.
- Manual checks use `test-vault/` (open it as an Obsidian vault, build with `npm run dev`, and link or copy `main.js`, `manifest.json`, `styles.css` into `test-vault/.obsidian/plugins/patchwork/`). Check light and dark, and widths of about 390, 768 and desktop.
- Not covered by automation: Live Preview integration, the editor dialog, the lightbox, mobile. Verify by hand before a release.
- CI: `.github/workflows/ci.yml` runs install, test and build on pull requests and pushes to `main`.
- Obsidian's lint rules (`eslint-plugin-obsidianmd`, which the community directory's scan runs): not a project dependency, because typescript-eslint cannot run on the project's TypeScript 7. Run them from a scratch folder holding a copy of `src/`, `tsconfig.json`, `manifest.json` and `LICENSE`, with `eslint` 9, `typescript-eslint` 8, `typescript` 6, `obsidian`, `@codemirror/state`, `@codemirror/view` and `@types/node` installed, and the plugin's recommended config with `projectService`. Last run 2026-12-07 (0.6.0, PAT-92): no errors; the 5 warnings left are explained in PAT-92.
