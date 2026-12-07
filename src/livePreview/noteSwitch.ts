// Live Preview: mark the editor of a note with `patchwork: false`, so features drawn by CSS alone (the
// height limit for single pictures, the collage callout's hidden border and title) leave that note as
// Obsidian draws it, and collages already drawn there are put back as plain callouts. Reading view
// marks its sections the same way from a post-processor.
import { EditorState } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { headLines } from "../core/frontmatter";
import { isDisabledByFrontmatter } from "../core/noteSettings";
import { NOTE_OFF_CLASS } from "../core/params";

export { NOTE_OFF_CLASS };

/** Reads only the note's head (through its frontmatter), not the whole document. */
const isOff = (state: EditorState) =>
  isDisabledByFrontmatter(headLines(state.doc.lines, (i) => state.doc.line(i + 1).text));

const OFF: Record<string, string> = { class: NOTE_OFF_CLASS };
const ON: Record<string, string> = {};

export const noteSwitchAttributes = EditorView.editorAttributes.compute(["doc"], (state) =>
  isOff(state) ? OFF : ON);

/**
 * Calls `onSwitch` with the editor after its note is turned off or on. Live Preview keeps a collage's
 * callout element while its text is unchanged, so the collages already drawn must be redrawn (or put
 * back) by hand. Runs on the next frame, once the editor carries its new class.
 */
export function noteSwitchWatcher(onSwitch: (view: EditorView) => void) {
  return ViewPlugin.fromClass(class {
    private frame = 0;
    constructor(private view: EditorView) {}
    update(u: ViewUpdate) {
      if (!u.docChanged || this.frame || isOff(u.startState) === isOff(u.state)) return;
      const win = this.view.dom.ownerDocument.defaultView ?? window;
      this.frame = win.requestAnimationFrame(() => { this.frame = 0; onSwitch(this.view); });
    }
    destroy() { if (this.frame) (this.view.dom.ownerDocument.defaultView ?? window).cancelAnimationFrame(this.frame); }
  });
}
