# templates

Built-in collage layouts as data (`default.json`).

- Not here: validation, scoring or selection (`core/templates.ts`); rendering (`collage/`, `ui/templatePicker.ts`).
- Depends on: nothing.
- Used by: `main.ts`, which hands the layouts to the rest.
- A released layout name is never renamed, removed or reused; `test/templates.test.ts` lists them. After changing the set, run `node scripts/contact-sheet.mjs` to regenerate the contact sheets.
