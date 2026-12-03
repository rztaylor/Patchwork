# Release

- Maturity: pre-1.0 (`0.0.1`). Decision needed: first public version (suggest `1.0.0` at directory submission).
- Versioning: semver. Git tag equals `manifest.json` `version` exactly, with no `v` prefix (Obsidian requires this).
- `versions.json` maps each plugin version to its minimum Obsidian version. Add a line for every release.
- Release assets: `main.js`, `manifest.json`, `styles.css`, attached to a GitHub release named after the tag.
- Changelog: `CHANGELOG.md`; the release notes for a version are its changelog section.
- Validation before tagging: `npm test`, `npm run build`, and the manual checks in `testing.md`.
- Hosted workflow: `.github/workflows/release.yml`, triggered by a pushed tag. It checks the tag against `manifest.json`, tests, builds, and creates the release with `contents: write` permission only. No secrets beyond the built-in `GITHUB_TOKEN`.
- Manual release: bump `manifest.json`, `package.json` and `versions.json`, update `CHANGELOG.md`, merge, then tag `main` and push the tag. Rollback: delete the release and tag, fix, and tag a new patch version.
- Directory listing: submitted by pull request to `obsidianmd/obsidian-releases` (see `docs/Marketing-Plan.md`).
- Not used: checksums, signing, SBOM.
