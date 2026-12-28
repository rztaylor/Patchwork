# core

Pure logic: reading and rewriting a note's text, laying pictures out, and deciding rules. Tested in `test/`.

- Not here: DOM, Obsidian or CodeMirror calls, or file access.
- Depends on: nothing outside this folder.
- Used by: `collage/`, `float/`, `gallery/`, `lightbox/`, `livePreview/`, `main.ts`, `noteOff.ts`, `obsidian.ts`, `ui/`.
- What kind a line of a note is, and which block it is in, is asked of `noteIndex.ts`: a function that needs it takes a `NoteIndex`, not the lines. A picture's link is recognised, taken apart and put back in `embed.ts` only, and its settings are read and written through `embedSegments.ts`.
- The files that rewrite a note's text give plain markdown, which the caller applies as one editor change. `noteSettings.ts` changes a properties object instead, for Obsidian to write.

Files. The header of each says what it owns:

- Reading a note: `frontmatter.ts`, `header.ts`, `noteStructure.ts`, `noteIndex.ts`, `embed.ts`, `embedSegments.ts`, `params.ts`, `galleryRuns.ts`, `block.ts`, `selection.ts`.
- Rewriting a note's text: `edit.ts`, `embedEdit.ts`, `layoutEdit.ts`, `convert.ts`, `noteLines.ts`, `regroup.ts`, `drop.ts`, `dropAim.ts`, `collage.ts`, `insertPlan.ts`, `textChange.ts`.
- The dialogs: `arrange.ts`, `dialogState.ts`, `draft.ts`, `drawnPictures.ts`, `followPictures.ts`, `pendingSave.ts`, `picture.ts`.
- Layout and styling: `rows.ts`, `galleryPlan.ts`, `layoutLoop.ts`, `templates.ts`, `crop.ts`, `collageInputs.ts`, `float.ts`, `floatWrap.ts`, `focus.ts`, `frame.ts`, `caption.ts`, `pageStyle.ts`.
- The lightbox: `zoom.ts`, `scroll.ts`.
- Settings: `settings.ts`, `settingsCatalog.ts`, `noteSettings.ts`, `overrides.ts`.
- Shared: `files.ts`, `goFirst.ts`, `keyboard.ts`, `focusKey.ts`, `boundedCache.ts`.
