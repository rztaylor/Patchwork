# properties

Writing a note's properties (`properties.ts`): the one place Patchwork changes them, which says so in a notice when Obsidian cannot, as when they have a mistake in them.

- Not here: which properties there are and what a change to them is (`core/noteSettings.ts`); showing the saved values again after a failure, which is the caller's.
- Depends on: `obsidian.ts` (saving canvas cards first), `obsidian`.
- Used by: `noteOff.ts`, `ui/`.
