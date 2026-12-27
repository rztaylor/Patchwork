# core

Pure logic: whatever reads or rewrites a note's text, lays pictures out or decides a rule. Tested in `test/`.

- Not here: DOM, Obsidian or CodeMirror calls, or file access.
- Depends on: nothing outside this folder.
- Used by: `collage/`, `float/`, `gallery/`, `lightbox/`, `livePreview/`, `main.ts`, `noteOff.ts`, `obsidian.ts`, `ui/`.
- A question about a note's lines is answered in one place, `noteIndex.ts`; a picture's settings are read and written by one grammar, `embedSegments.ts`.
- Every rewrite gives plain markdown, which the caller applies as one editor change.

Files. The header of each says what it owns:

- Reading a note: `frontmatter.ts`, `header.ts`, `noteStructure.ts`, `noteIndex.ts`, `embedSegments.ts`, `params.ts`, `block.ts`, `selection.ts`.
- Rewriting a note: `edit.ts`, `embedEdit.ts`, `layoutEdit.ts`, `convert.ts`, `noteLines.ts`, `regroup.ts`, `drop.ts`, `dropAim.ts`, `collage.ts`, `insertPlan.ts`, `textChange.ts`.
- The dialogs: `arrange.ts`, `dialogState.ts`, `draft.ts`, `drawnPictures.ts`, `followPictures.ts`, `pendingSave.ts`, `picture.ts`.
- Layout and styling: `rows.ts`, `galleryPlan.ts`, `layoutLoop.ts`, `templates.ts`, `collageInputs.ts`, `float.ts`, `focus.ts`, `frame.ts`, `caption.ts`, `pageStyle.ts`.
- The lightbox: `zoom.ts`, `scroll.ts`.
- Settings: `settings.ts`, `settingsCatalog.ts`, `noteSettings.ts`, `overrides.ts`.
- Shared: `files.ts`, `keyboard.ts`, `boundedCache.ts`.
