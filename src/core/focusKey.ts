// Pure: the names that mark a dialog's or popover's controls (`data-key`), so the one being used can be found
// again after a redraw. Written and read only here. No DOM, no Obsidian imports.

/**
 * The name of a setting's control: its slider (`gap`), or with `part` one of its choices (`frameColor:white`)
 * or its reset arrow (`gap:reset`). A setting's name has no colon; a part may (`shape:16:9`). With an empty
 * `part` it is also what the names of all its choices begin with (`frameColor:`).
 */
export function focusKey(setting: string, part?: string): string {
  return part === undefined ? setting : `${setting}:${part}`;
}

/** The setting a control's name belongs to. */
export function focusKeySetting(key: string): string {
  return key.split(":", 1)[0];
}
