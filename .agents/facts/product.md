# Product

- Name: Patchwork. Plugin id `patchwork` (was `pthwk` until 2026-12-07, before any release; see `docs/dev/decisions.md`). CSS classes and variables use the `patchwork-` prefix. Caption parameter prefix `pw:`. Licence MIT.
- Repository: https://github.com/rztaylor/Patchwork (public).
- Shape: Obsidian community plugin, desktop only (`isDesktopOnly: true`); mobile is turned on in a later release, after the phone check (PAT-55), with no version number promised. Minimum app version in `manifest.json`.
- Audience: Obsidian users who keep photos in notes (travel, journals, projects).
- Principle: nothing is locked in. Galleries are plain consecutive image embeds; collages are normal callouts.
- Spec: `docs/dev/specs/Specification.md` (purpose, syntax, layout engine, editor, settings).

## Direction

Patchwork is listed in the Obsidian community plugin directory. Next: release 1.1.0 (picture dragging, the Picture dialog, single-picture crop and captions; still desktop only), then check and turn on mobile in a later release. What shows Patchwork to people: the `README.md` (screenshots in `docs/media/`), the user guide `docs/user/Guide.md`, and the directory listing's slides and icon in `docs/media/listing/` with the listing text in `docs/dev/guides/Marketing-Plan.md` sections 4 and 5.

Current version: see `manifest.json`.
