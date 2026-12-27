// Live Preview: a floated picture is shown at its width, against its side, with the text below it and a
// hint in the space beside it. A centred, cropped or captioned picture is shown as such. Text never wraps in
// the editor: a floated line has no height there, so the lines after it would paint over the picture. While the
// Patchwork button is on in settings, a picture that can float also gets that button in its hover bar, which
// opens the picture menu, and a drag grip if it can move. The hint, caption, button and grip go in the box
// Obsidian draws around a picture, so a bare <img>, as a web picture is, gets none of them. Obsidian draws the
// picture itself; this finds it, matches it to its place in the note and styles it.
import type { Text } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { findFloatablePictures, floatableAt, galleriesWhenOn, noFloatSelector, type FloatablePicture } from "../core/float";
import { isDisabledByFrontmatter } from "../core/noteSettings";
import type { PatchworkSettings } from "../core/settings";
import { clearCenter, clearCrop, clearFloat, clearSingleCaption, pruneFloats, releaseFloats, setCenter, setCrop, setFloat, setSingleCaption } from "../float/apply";
import { removeFloatHint, removePictureButton, setFloatHint, setPictureButton } from "../ui/floatControls";
import { openPictureMenu } from "../ui/pictureMenu";
import { canDragPicture, draggableLines } from "../core/drop";
import { pictureAtCursor } from "../core/noteLines";
import { removeDragGrip, setDragGrip } from "./pictureDrag";
import { docIndex, docLines } from "./docLines";
import { EMBED, IMAGE_EMBED } from "../gallery/embeds";
import { followWindow, nextFrame } from "../dom";
import { refreshGalleries } from "./gallery";

/** Live Preview's elements for each place core says a picture may not float (`NO_FLOAT_PLACES`). */
const SKIP = noFloatSelector({
  list: ".HyperMD-list-line",
  quote: ".HyperMD-quote",
  callout: ".callout",
  table: ".cm-table-widget",
  link: "a",
  gallery: ".patchwork-gallery",
  collage: ".patchwork-collage",
});
/** Pictures drawn by Obsidian in the editor, where one may float; an embed's own `<img>` goes with its embed. */
const PICTURES = `${IMAGE_EMBED}:not(:is(${SKIP}) *), img:not(.cm-widgetBuffer, ${EMBED} *, :is(${SKIP}) *)`;
/** The grips of single pictures; a gallery picture's is the gallery widget's own. */
const GRIPS = `${IMAGE_EMBED} .patchwork-drag-grip`;

export function floatPlugin(getSettings: () => PatchworkSettings) {
  return ViewPlugin.fromClass(class {
    private pictures: FloatablePicture[] = [];
    /** Lines whose picture gets a drag grip. */
    private draggable: ReadonlySet<number> = new Set();
    private doc: Text | null = null;
    private key = "";
    private mo: MutationObserver | null = null;
    private cancel: (() => void) | null = null;
    private unfollow: () => void;

    constructor(private view: EditorView) {
      view.contentDOM.addEventListener("load", this.onLoad, true);
      // Followed by the scroller, whose class CodeMirror leaves alone, when the pane moves to another window.
      this.unfollow = followWindow(view.scrollDOM, (win) => {
        // Obsidian adds and replaces picture elements on its own schedule (loading, scrolling).
        this.mo = new win.MutationObserver(() => this.schedule());
        this.mo.observe(view.contentDOM, { childList: true, subtree: true });
        this.schedule();
        return () => { this.mo?.disconnect(); this.cancel?.(); this.cancel = null; };
      });
    }

    /**
     * A picture that has just loaded has its width now, which decides whether it has room for the hover bar.
     * Loading changes no elements, so the observer does not see it.
     */
    private onLoad = (e: Event) => {
      if ((e.target as Element).closest(IMAGE_EMBED)) this.schedule();
    };

    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || u.transactions.some((t) => t.effects.some((e) => e.is(refreshGalleries)))) this.schedule();
    }

    /**
     * Restyle on the next frame, outside CodeMirror's own update and measure passes: writing there made
     * every change start another pass. CodeMirror is asked to measure once afterwards, if anything changed.
     */
    schedule() {
      this.cancel ??= nextFrame(this.view.dom, () => {
        this.cancel = null;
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
          const index = docIndex(doc);
          const galleries = galleriesWhenOn(settings);
          this.pictures = isDisabledByFrontmatter(index.lines) ? [] : findFloatablePictures(index, settings.floatWidth, galleries);
          this.draggable = draggableLines(index, this.pictures, galleries);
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
          const match = this.pictureFor(el);
          if (!match) continue;
          // Obsidian's own picture element; a bare <img> (no box around it) can float but holds no buttons or hint.
          const box = el.matches(IMAGE_EMBED) ? el : null;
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
            if (this.draggable.has(match.line)) {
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
          const box = button.closest<HTMLElement>(IMAGE_EMBED);
          if (box && !controlled.has(box)) removePictureButton(box);
        });
        view.contentDOM.querySelectorAll<HTMLElement>(GRIPS).forEach((grip) => {
          const box = grip.closest<HTMLElement>(IMAGE_EMBED);
          if (box && !dragged.has(box)) removeDragGrip(box);
        });
        pruneFloats(view.contentDOM);
        // The button, grip, hint and captions just added need no pass of their own. Nothing of Obsidian's is
        // dropped with them: a pass runs in one go, and what changed before it began is in the page it read.
        this.mo?.takeRecords();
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

    /** The picture this element shows as a drag of it starts, if it can still be dragged to another place in the note (PAT-150). */
    private dragSource(box: HTMLElement) {
      const { view } = this;
      let pos: number;
      try { pos = view.posAtDOM(box); } catch { return null; }
      const line = view.state.doc.lineAt(pos);
      const index = docIndex(view.state.doc);
      if (isDisabledByFrontmatter(index.lines)) return null;
      const at = pictureAtCursor(index.lines, line.number - 1, pos - line.from);
      const galleries = galleriesWhenOn(getSettings());
      return at && canDragPicture(index, at, galleries) ? { view, at, galleries } : null;
    }

    /** The Patchwork button was pressed: open the picture menu for this picture under it. */
    private openMenu(box: HTMLElement, button: HTMLElement) {
      const { view } = this;
      let pos: number;
      try { pos = view.posAtDOM(box); } catch { return; }
      const line = view.state.doc.lineAt(pos);
      const at = pictureAtCursor(docLines(view.state.doc), line.number - 1, pos - line.from);
      if (at) openPictureMenu(button, view, at, getSettings());
    }

    destroy() {
      this.unfollow();
      this.view.contentDOM.removeEventListener("load", this.onLoad, true);
      this.view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-picture-button").forEach((button) => {
        const box = button.closest<HTMLElement>(IMAGE_EMBED);
        if (box) removePictureButton(box);
      });
      this.view.contentDOM.querySelectorAll<HTMLElement>(GRIPS).forEach((grip) => {
        const box = grip.closest<HTMLElement>(IMAGE_EMBED);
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
