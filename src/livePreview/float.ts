// Live Preview: a floated picture is shown at its width, against its side, with the text below it and a
// hint in the space beside it. Text never wraps in the editor: a floated line has no height there, so
// the lines after it would paint over the picture. Every picture that can float also gets the Left,
// None and Right buttons. Obsidian draws the picture itself; this finds it, matches it to its place
// in the note and styles it.
import type { Text } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { alignEditAt, alignOf, findFloatablePictures, floatableAt, type Align, type FloatablePicture } from "../core/float";
import { isDisabledByFrontmatter } from "../core/noteSettings";
import type { PatchworkSettings } from "../core/settings";
import { clearCenter, clearFloat, pruneFloats, releaseFloats, setCenter, setFloat } from "../float/apply";
import { removeAlignButtons, removeFloatHint, setAlignButtons, setFloatHint } from "../ui/floatControls";
import { refreshGalleries } from "./gallery";

/** Pictures drawn by Obsidian in the editor. Our own galleries, collages and other callouts are skipped. */
const PICTURES = ".internal-embed.image-embed, img:not(.cm-widgetBuffer)";
const SKIP = ".patchwork-gallery, .patchwork-collage, .callout, .cm-table-widget, .HyperMD-list-line, .HyperMD-quote";

/** Pictures in an auto-gallery are not single, so they cannot float, while galleries are on. */
const galleriesOf = (s: PatchworkSettings) => (s.enabled ? { sameLine: s.sameLine } : null);

export function floatPlugin(getSettings: () => PatchworkSettings) {
  return ViewPlugin.fromClass(class {
    private pictures: FloatablePicture[] = [];
    private doc: Text | null = null;
    private key = "";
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

    /** Style every picture on screen that can float. Returns true when any picture changed size or place. */
    private apply(): boolean {
      let changed = false;
      try {
        const { view } = this;
        const doc = view.state.doc;
        const settings = getSettings();
        const key = JSON.stringify([settings.floatWidth, galleriesOf(settings)]);
        if (doc !== this.doc || key !== this.key) {
          const lines = doc.toString().split("\n");
          this.pictures = isDisabledByFrontmatter(lines) ? [] : findFloatablePictures(lines, settings.floatWidth, galleriesOf(settings));
          this.doc = doc;
          this.key = key;
        }
        const floated = new Set<HTMLElement>();
        const centred = new Set<HTMLElement>();
        const controlled = new Set<HTMLElement>();
        for (const el of Array.from(view.contentDOM.querySelectorAll<HTMLElement>(PICTURES))) {
          if (el.tagName === "IMG" && el.parentElement?.closest(".internal-embed")) continue;
          if (el.closest(SKIP)) continue;
          const match = this.pictureFor(el);
          if (!match) continue;
          // Obsidian's own picture element; a bare <img> (no box around it) can float but holds no buttons or hint.
          const box = el.matches(".image-embed") ? el : null;
          if (match.side) {
            if (setFloat(el, { side: match.side, width: match.width, radius: settings.radius }, view.contentDOM)) changed = true;
            if (box) setFloatHint(box, match.side, match.width);
            floated.add(el);
          } else if (match.center) {
            if (setCenter(el)) changed = true;
            centred.add(el);
          }
          if (box && settings.floatControl) {
            setAlignButtons(box, alignOf(match), (align) => this.pick(box, align));
            controlled.add(box);
          }
        }
        // A picture whose pw:float was removed keeps its element when Obsidian reuses it.
        view.contentDOM.querySelectorAll<HTMLElement>("[data-patchwork-float]").forEach((el) => {
          if (!floated.has(el)) { clearFloat(el); removeFloatHint(el); changed = true; }
        });
        view.contentDOM.querySelectorAll<HTMLElement>("[data-patchwork-center]").forEach((el) => {
          if (!centred.has(el)) { clearCenter(el); changed = true; }
        });
        view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-align").forEach((group) => {
          const box = group.closest<HTMLElement>(".image-embed");
          if (box && !controlled.has(box)) removeAlignButtons(box);
        });
        pruneFloats(view.contentDOM);
      } catch (e) {
        console.warn("Patchwork: Live Preview float failed", e);
      }
      return changed;
    }

    /** The picture that can float which this element shows, by its position in the note. */
    private pictureFor(el: HTMLElement): FloatablePicture | undefined {
      let pos: number;
      try { pos = this.view.posAtDOM(el); } catch { return undefined; }
      const line = this.view.state.doc.lineAt(pos);
      return floatableAt(this.pictures, line.number - 1, pos - line.from);
    }

    /** A button was clicked: write or remove pw:float or pw:center on that picture, as one undo step. */
    private pick(box: HTMLElement, align: Align | null) {
      const { view } = this;
      let pos: number;
      try { pos = view.posAtDOM(box); } catch { return; }
      const line = view.state.doc.lineAt(pos);
      const s = getSettings();
      const edit = alignEditAt(view.state.doc.toString().split("\n"), line.number - 1, pos - line.from, align, s.floatWidth, galleriesOf(s));
      if (!edit) return;
      view.dispatch({ changes: { from: line.from + edit.from, to: line.from + edit.to, insert: edit.insert }, userEvent: "input" });
    }

    destroy() {
      if (this.frame) (this.view.dom.ownerDocument.defaultView ?? window).cancelAnimationFrame(this.frame);
      this.mo.disconnect();
      this.view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-align").forEach((group) => {
        const box = group.closest<HTMLElement>(".image-embed");
        if (box) removeAlignButtons(box);
      });
      this.view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-float-hint").forEach((hint) => hint.remove());
      this.view.contentDOM.querySelectorAll<HTMLElement>("[data-patchwork-center]").forEach(clearCenter);
      releaseFloats(this.view.contentDOM);
    }
  });
}
