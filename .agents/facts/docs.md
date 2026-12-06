# Documentation

- `README.md`: the Obsidian plugin browser listing page, a homepage led by screenshots. Media must use absolute `raw.githubusercontent.com` URLs. Preview it in Obsidian with `node scripts/readme-preview.mjs` (writes `test-vault/README preview/`, gitignored).
- `docs/user/Guide.md`: the user guide, the full reference (settings, commands, parameters, keyboard use). Update it in the same change as user-visible behaviour.
- `docs/dev/specs/Specification.md`: product and design spec. Update it in the same change as behaviour changes.
- `docs/dev/guides/Marketing-Plan.md`: demo media and community listing plan.
- `CHANGELOG.md`: curated, Keep a Changelog format, with an `Unreleased` section.
- Contributor docs live under `docs/dev/` (`specs/`, `guides/`, `plans/`, `decisions.md`). User docs go in `docs/user/`.
- Media for the README lives in `docs/media/` and is not part of the release assets.
