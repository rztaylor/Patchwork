# Release

- Maturity: the first release is `1.0.0` (decided 2026-12-07, see `docs/dev/decisions.md`). The note syntax is a public interface: breaking it needs a major version. Bug fixes and dependency updates are patch releases (`1.0.1`); turning on mobile after the phone check (PAT-55) is `1.1.0`.
- Versioning: semver. Git tag equals `manifest.json` `version` exactly, with no `v` prefix (Obsidian requires this).
- `versions.json` maps each plugin version to its minimum Obsidian version. Add a line for every release.
- Release assets: `main.js`, `manifest.json`, `styles.css`, attached to a GitHub release named after the tag.
- Changelog: `CHANGELOG.md`; the release notes for a version are its changelog section.
- Validation before tagging: `npm test`, `npm run build`, and the manual checks in `testing.md`.
- Hosted workflow: `.github/workflows/release.yml`, triggered by a pushed tag. It checks the tag against `manifest.json`, tests, builds, and creates the release with `contents: write` permission only. No secrets beyond the built-in `GITHUB_TOKEN`.
- Manual release: bump `manifest.json`, `package.json` and `versions.json`, update `CHANGELOG.md`, merge, then tag `main` and push the tag. Rollback: delete the release and tag, fix, and tag a new patch version.
- Directory listing: submitted through the form at community.obsidian.md, not by pull request (changed May 2026). The listing's icon, descriptions, categories and screenshots are edited there; the approved text is kept in `docs/dev/guides/Marketing-Plan.md` section 5. Each release is scanned automatically; errors block installs until a new release fixes them.
- Not used: checksums, signing, SBOM.
