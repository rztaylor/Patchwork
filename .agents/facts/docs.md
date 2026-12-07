# Documentation

- `README.md`: a homepage led by screenshots, shown on GitHub, in Obsidian's plugin browser, and as an excerpt below the slides on the community directory listing (whose icon, descriptions and slides are set in the directory, see `docs/dev/guides/Marketing-Plan.md` section 5). Media must use absolute `raw.githubusercontent.com` URLs. Preview it, and the user guide, in Obsidian with `node scripts/readme-preview.mjs` (writes `test-vault/README preview/`, gitignored).
- `docs/user/Guide.md`: the user guide, the full reference (settings, commands, parameters, keyboard use), illustrated. Its images use relative paths (`../media/`), since GitHub resolves them and the plugin browser never shows the guide. Update it in the same change as user-visible behaviour.
- `docs/dev/specs/Specification.md`: product and design spec. Update it in the same change as behaviour changes.
- `docs/dev/guides/Marketing-Plan.md`: demo media and community listing plan.
- `CONTRIBUTING.md`: how to set up, check and propose changes; the community directory's scorecard looks for it. Keep its commands in step with `package.json` and `testing.md`.
- `CHANGELOG.md`: curated, Keep a Changelog format, with an `Unreleased` section.
- Contributor docs live under `docs/dev/` (`specs/`, `guides/`, `plans/`, `decisions.md`). User docs go in `docs/user/`.
- Media for the README lives in `docs/media/`, and the guide's own images in `docs/media/guide/` (the guide reuses README images too). The community listing's slides, their HTML and captures live in `docs/media/listing/` and are rebuilt with `node scripts/listing-slides.mjs` (Marketing-Plan.md section 4). None of these is part of the release assets.
