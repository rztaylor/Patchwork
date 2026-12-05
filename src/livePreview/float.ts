// Live Preview: a floated picture is shown at its width, against its side, with the text below it.
// Text never wraps in the editor: a floated line has no height there, so the lines after it would
// paint over the picture. Obsidian draws the picture itself; this finds it, matches it to its line
// of the note and styles it.
import type { Text } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { findFloatLines, type FloatLine } from "../core/float";
import { isDisabledByFrontmatter } from "../core/params";
import type { PatchworkSettings } from "../core/settings";
import { clearFloat, pruneFloats, releaseFloats, setFloat } from "../float/apply";
import { refreshGalleries } from "./gallery";

/** Pictures drawn by Obsidian in the editor. Our own galleries, collages and other callouts are skipped. */
const PICTURES = ".internal-embed.image-embed, img:not(.cm-widgetBuffer)";
const SKIP = ".pthwk-gallery, .pthwk-collage, .callout, .cm-table-widget, .HyperMD-list-line, .HyperMD-quote";

export function floatPlugin(getSettings: () => PatchworkSettings) {
  return ViewPlugin.fromClass(class {
    private floats: FloatLine[] = [];
    private doc: Text | null = null;
    private width = -1;
    private mo: MutationObserver;
    private frame = 0;

    constructor(private view: EditorView) {
      const win = view.dom.ownerDocument.defaultView ?? window;
      // Obsidian adds and replaces picture elements on its own schedule (loading, scrolling).
      this.mo = new win.MutationObserver(() => this.schedule());
      this.mo.observe(view.contentDOM, { childList: true, subtree: true });
      this.schedule();
    }

    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || u.transactions.some((t) => t.effects.some((e) => e.is(refreshGalleries)))) this.schedule();
    }

    /**
     * Restyle on the next frame, outside CodeMirror's own update and measure passes: writing there made
     * every change start another pass. CodeMirror is asked to measure once afterwards, if anything changed.
     */
    schedule() {
      if (this.frame) return;
      const win = this.view.dom.ownerDocument.defaultView ?? window;
      this.frame = win.requestAnimationFrame(() => {
        this.frame = 0;
        if (this.apply()) this.view.requestMeasure();
      });
    }

    /** Style every floated picture on screen. Returns true when any picture changed. */
    private apply(): boolean {
      let changed = false;
      try {
        const { view } = this;
        const doc = view.state.doc;
        const defaultWidth = getSettings().floatWidth;
        if (doc !== this.doc || defaultWidth !== this.width) {
          const lines = doc.toString().split("\n");
          this.floats = isDisabledByFrontmatter(lines) ? [] : findFloatLines(lines, defaultWidth);
          this.doc = doc;
          this.width = defaultWidth;
        }
        const radius = getSettings().radius;
        const seen = new Set<HTMLElement>();
        for (const el of Array.from(view.contentDOM.querySelectorAll<HTMLElement>(PICTURES))) {
          if (el.tagName === "IMG" && el.parentElement?.closest(".internal-embed")) continue;
          if (el.closest(SKIP)) continue;
          const match = this.floatFor(el);
          if (!match) continue;
          if (setFloat(el, { side: match.side, width: match.width, radius }, view.contentDOM)) changed = true;
          seen.add(el);
        }
        // A picture whose pw:float was removed keeps its element when Obsidian reuses it.
        view.contentDOM.querySelectorAll<HTMLElement>("[data-pthwk-float]").forEach((el) => {
          if (!seen.has(el)) { clearFloat(el); changed = true; }
        });
        pruneFloats(view.contentDOM);
      } catch (e) {
        console.warn("Patchwork: Live Preview float failed", e);
      }
      return changed;
    }

    /** The floated embed this picture element shows, by its position in the note. */
    private floatFor(el: HTMLElement): FloatLine | undefined {
      let pos: number;
      try { pos = this.view.posAtDOM(el); } catch { return undefined; }
      const line = this.view.state.doc.lineAt(pos);
      const onLine = this.floats.filter((f) => f.line === line.number - 1);
      if (onLine.length <= 1) return onLine[0];
      const at = pos - line.from;
      return onLine.find((f) => at >= f.from && at <= f.to);
    }

    destroy() {
      if (this.frame) (this.view.dom.ownerDocument.defaultView ?? window).cancelAnimationFrame(this.frame);
      this.mo.disconnect();
      releaseFloats(this.view.contentDOM);
    }
  });
}
