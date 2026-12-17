# Contributing to Patchwork

Thanks for helping. Patchwork is an Obsidian plugin that lays out the pictures in a note as galleries and collages, keeping everything as plain markdown. Bug reports, ideas and pull requests are all welcome.

## Before you start

- **Bugs and ideas:** open an issue first, with the markdown that shows the problem and a screenshot if you can. For a larger change, agree the approach in the issue before writing code.
- **The one rule:** every change Patchwork makes to a note is plain markdown that still reads well without the plugin. Don't add syntax that would break a note when Patchwork is turned off.
- Read the [specification](docs/dev/specs/Specification.md) for how things are meant to work and the [decision log](docs/dev/decisions.md) for why. The [user guide](docs/user/Guide.md) describes every feature from the user's side.

## Setting up

You need Node.js 24 or later and Obsidian.

```bash
npm ci
npm run dev
```

`npm run dev` rebuilds `main.js` whenever a file changes. The repository's `test-vault/` is a vault with demo notes (`Demo/`) and awkward test cases (`Tests/`). Its plugin folder links to the build, so open `test-vault` in Obsidian and turn Patchwork off and on in Settings, Community plugins, to load a new build.

## Code layout

- `src/core/` holds pure logic with no Obsidian or DOM imports: row layout, collage templates, parsing the `pw:` parameters, edits to the markdown. It is unit-tested in `test/`.
- The other folders in `src/` hold the Obsidian and DOM code: Reading view, Live Preview, the lightbox, the editor and settings. Each folder has a `BOUNDARY.md` saying what it owns.

## Checks

```bash
npm test
npm run build
```

`npm test` runs the unit tests with `node --test`. `npm run build` typechecks, then builds `main.js`. CI runs both on every pull request.

To see whether the tests would notice the core logic going wrong, run `node scripts/mutation-check.mjs` (about two minutes, stopped after 25; `--files params.ts` checks one file). It breaks each line of `src/core/` in small ways on a scratch copy and lists the changes no test caught. When you add tests for a gap, run it on that file; when a surviving change truly makes no difference, add it to `scripts/mutation-allow.json` with the reason.

Live Preview, the editor, the lightbox and printing have no automated tests. Check them by hand in `test-vault`, in light and dark themes and at a narrow width, and include screenshots in the pull request for any visible change.

Photos added to `test-vault` must have their EXIF and GPS data stripped.

## Pull requests

- Work on a branch, not `main`, and keep each pull request to one change.
- Add or update tests in `test/` for changes to `src/core/`.
- Update the user guide, the spec and `CHANGELOG.md` (under Unreleased) in the same pull request when behaviour changes.
- `main` is protected: pull requests need the CI check to pass before they merge.

## Licence

By contributing you agree that your work is released under the project's [MIT licence](LICENSE).
