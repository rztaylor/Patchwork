// Live Preview: a floated picture is shown at its width, against its side, with the text below it and a
// hint in the space beside it. A picture with pw:crop is shown at that shape. Text never wraps in the editor: a floated line has no height there, so
// the lines after it would paint over the picture. Every picture that can float also gets a Patchwork
// button in its hover bar, which opens the picture menu. Obsidian draws the picture itself; this finds it, matches it to its place
// in the note and styles it.
import type { Text } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { findFloatablePictures, floatableAt, galleriesWhenOn, type FloatablePicture } from "../core/float";
import { isDisabledByFrontmatter } from "../core/noteSettings";
import type { PatchworkSettings } from "../core/settings";
import { clearCenter, clearCrop, clearFloat, clearSingleCaption, pruneFloats, releaseFloats, setCenter, setCrop, setFloat, setSingleCaption } from "../float/apply";
import { removeFloatHint, removePictureButton, setFloatHint, setPictureButton } from "../ui/floatControls";
import { openPictureMenu } from "../ui/pictureMenu";
import { canDragPicture } from "../core/drop";
import { pictureAtCursor } from "../core/noteLines";
import { removeDragGrip, setDragGrip } from "./pictureDrag";
import { refreshGalleries } from "./gallery";

/** Pictures drawn by Obsidian in the editor. Our own galleries, collages and other callouts are skipped. */
const PICTURES = ".internal-embed.image-embed, img:not(.cm-widgetBuffer)";
const SKIP = ".patchwork-gallery, .patchwork-collage, .callout, .cm-table-widget, .HyperMD-list-line, .HyperMD-quote";


export function floatPlugin(getSettings: () => PatchworkSettings) {
  return ViewPlugin.fromClass(class {
    private pictures: FloatablePicture[] = [];
    private doc: Text | null = null;
    private key = "";
    private mo: MutationObserver;
    private frame = 0;
    private split: { doc: Text | null; lines: string[] } = { doc: null, lines: [] };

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
        const key = JSON.stringify([settings.floatWidth, galleriesWhenOn(settings), settings.singleCaptions]);
        if (doc !== this.doc || key !== this.key) {
          const lines = doc.toString().split("\n");
          this.pictures = isDisabledByFrontmatter(lines) ? [] : findFloatablePictures(lines, settings.floatWidth, galleriesWhenOn(settings));
          this.doc = doc;
          this.key = key;
        }
        const floated = new Set<HTMLElement>();
        const centred = new Set<HTMLElement>();
        const cropped = new Set<HTMLElement>();
        const captioned = new Set<HTMLElement>();
        const controlled = new Set<HTMLElement>();
        const dragged = new Set<HTMLElement>();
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
          if (match.crop) {
            if (setCrop(el, match.crop)) changed = true;
            cropped.add(el);
          }
          if (match.caption && box) {
            if (setSingleCaption(box, { mode: settings.singleCaptions, text: match.caption })) changed = true;
            captioned.add(box);
          }
          if (box && settings.pictureButton) {
            setPictureButton(box, (button) => this.openMenu(box, button));
            controlled.add(box);
            if (this.dragSource(box)) {
              setDragGrip(box, () => this.dragSource(box));
              dragged.add(box);
            }
          }
        }
        // A picture whose pw:float was removed keeps its element when Obsidian reuses it.
        view.contentDOM.querySelectorAll<HTMLElement>("[data-patchwork-float]").forEach((el) => {
          if (!floated.has(el)) { clearFloat(el); removeFloatHint(el); changed = true; }
        });
        view.contentDOM.querySelectorAll<HTMLElement>("[data-patchwork-center]").forEach((el) => {
          if (!centred.has(el)) { clearCenter(el); changed = true; }
        });
        view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-crop").forEach((el) => {
          if (!cropped.has(el)) { clearCrop(el); changed = true; }
        });
        view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-captioned").forEach((el) => {
          if (!captioned.has(el)) { clearSingleCaption(el); changed = true; }
        });
        view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-picture-button").forEach((button) => {
          const box = button.closest<HTMLElement>(".image-embed");
          if (box && !controlled.has(box)) removePictureButton(box);
        });
        view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-drag-grip").forEach((grip) => {
          const box = grip.closest<HTMLElement>(".image-embed");
          if (box && !dragged.has(box)) removeDragGrip(box);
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

    /** The picture this element shows, if it can be dragged to another place in the note (PAT-150). */
    private dragSource(box: HTMLElement) {
      const { view } = this;
      let pos: number;
      try { pos = view.posAtDOM(box); } catch { return null; }
      const line = view.state.doc.lineAt(pos);
      const lines = this.lines();
      if (isDisabledByFrontmatter(lines)) return null;
      const at = pictureAtCursor(lines, line.number - 1, pos - line.from);
      const galleries = galleriesWhenOn(getSettings());
      return at && canDragPicture(lines, at, galleries) ? { view, at, galleries } : null;
    }

    /** The note's lines, split once per version of the note. */
    private lines(): string[] {
      const doc = this.view.state.doc;
      if (doc !== this.split.doc) this.split = { doc, lines: doc.toString().split("\n") };
      return this.split.lines;
    }

    /** The Patchwork button was pressed: open the picture menu for this picture under it. */
    private openMenu(box: HTMLElement, button: HTMLElement) {
      const { view } = this;
      let pos: number;
      try { pos = view.posAtDOM(box); } catch { return; }
      const line = view.state.doc.lineAt(pos);
      const at = pictureAtCursor(view.state.doc.toString().split("\n"), line.number - 1, pos - line.from);
      if (at) openPictureMenu(button, view, at, getSettings());
    }

    destroy() {
      if (this.frame) (this.view.dom.ownerDocument.defaultView ?? window).cancelAnimationFrame(this.frame);
      this.mo.disconnect();
      this.view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-picture-button").forEach((button) => {
        const box = button.closest<HTMLElement>(".image-embed");
        if (box) removePictureButton(box);
      });
      this.view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-drag-grip").forEach((grip) => {
        const box = grip.closest<HTMLElement>(".image-embed");
        if (box) removeDragGrip(box);
      });
      this.view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-float-hint").forEach((hint) => hint.remove());
      this.view.contentDOM.querySelectorAll<HTMLElement>("[data-patchwork-center]").forEach(clearCenter);
      this.view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-crop").forEach(clearCrop);
      this.view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-captioned").forEach(clearSingleCaption);
      releaseFloats(this.view.contentDOM);
    }
  });
}
