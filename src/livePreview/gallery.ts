// Live Preview auto-gallery: a StateField block widget that replaces a run of consecutive
// image lines with justified rows. It stays drawn while the cursor is in it, outlined, and shows its
// lines only when asked (PAT-142). Source mode shows the note as text, so it gets no galleries.
import { App, editorInfoField, editorLivePreviewField } from "obsidian";
import { EditorSelection, EditorState, Facet, Prec, StateEffect, StateField, Range, Transaction, type Extension, type TransactionSpec } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, WidgetType, keymap } from "@codemirror/view";
import { stepOntoBlock, touches, type DrawnBlock } from "../core/block";
import { isDisabledByFrontmatter } from "../core/noteSettings";
import { cropAspect } from "../core/crop";
import type { ImageEmbed } from "../core/embed";
import type { ImageRun } from "../core/galleryRuns";
import type { Point } from "../core/focus";
import type { Galleries } from "../core/noteLines";
import { docLines, docRuns } from "./docLines";
import { BoundedCache } from "../core/boundedCache";
import { noteGalleryOverridesFromLines, withNoteGallery } from "../core/noteSettings";
import { shownCaption } from "../core/caption";
import { galleryRowSettings, type GalleryRowSettings, type PatchworkSettings } from "../core/settings";
import { mountRows, type Mounted } from "../gallery/layout";
import { divIn } from "../dom";
import { requestEdit, requestSettings } from "../ui/editBridge";
import { markInverted, pictureSrc, resolveImage } from "../obsidian";
import { createToolbar } from "../ui/toolbar";
import { galleriesWhenOn } from "../core/float";
import { isTyping } from "../core/textChange";
import { drawnAt } from "./drawnPlace";
import { addCellGrip } from "./pictureDrag";

/** Dispatched to every editor when the settings change, so galleries are rebuilt with the new values. */
export const refreshGalleries = StateEffect.define<null>();

/** Whether an editor draws any gallery. */
const drawsGalleries = Facet.define<boolean, boolean>({ combine: (values) => values.some(Boolean) });

/**
 * The files a gallery's links point at may have changed with no change to the note (a picture arrived by
 * sync, or was created, moved, deleted or replaced): read this editor's galleries again. One whose files
 * are as they were keeps its key and is not redrawn; an editor with no gallery is left alone.
 */
export function rereadGalleries(view: EditorView): void {
  if (view.state.facet(drawsGalleries)) view.dispatch({ effects: refreshGalleries.of(null) });
}

/** Show the lines of the gallery at this position, until the cursor leaves it (PAT-142). */
export const revealGallery = StateEffect.define<number>({ map: (pos, changes) => changes.mapPos(pos) });

/** The gallery's lines in the editor: put the cursor there and show them. */
export function showGalleryLines(view: EditorView, pos: number): void {
  view.dispatch({ selection: { anchor: pos }, effects: revealGallery.of(pos), scrollIntoView: true });
  view.focus();
}

// Caches so a widget that is destroyed and recreated while scrolling comes back at exactly the right
// size. Without them the editor measures a wrong height on every recreation and keeps correcting its
// scroll position. Bounded, as they would otherwise grow for as long as Obsidian is open.
const aspectCache = new BoundedCache<string, number>(2000); // resolved file path, or web address -> aspect ratio
const heightCache = new BoundedCache<string, number>(500); // run key -> last laid-out height
// The width galleries were last laid out at, per editor: a narrow split pane or a popout window lays
// out at its own width from the start (PAT-168).
const widthByView = new WeakMap<EditorView, number>();
// Keyed by DOM, because an unchanged gallery keeps its element while the widget object is replaced.
const mountedByDom = new WeakMap<HTMLElement, Mounted>();
const keyByDom = new WeakMap<HTMLElement, string>();
const SELECTED = "is-patchwork-selected";

/** One picture of a gallery, as it is drawn. */
interface PictureInputs {
  /** The link as written. */
  target: string;
  /** The vault file the link points at now; null while none matches, and for a picture from the web. */
  path: string | null;
  /** The address its picture loads from; null for a missing file. */
  src: string | null;
  focus?: Point;
  /** Shape forced on its cell (width / height). */
  crop?: number;
  /** The caption to show, if it has one. */
  caption?: string;
}

/**
 * Everything a gallery is drawn from. Its redraw key is this object as text and `toDOM` is given nothing
 * else to read, so whatever the drawing depends on is in the key: add to it here, never beside it.
 */
interface GalleryInputs {
  pictures: PictureInputs[];
  settings: GalleryRowSettings;
}

/** A gallery to draw: its inputs with the key made from them. */
interface Drawn { inputs: GalleryInputs; key: string }

const drawnFrom = (inputs: GalleryInputs): Drawn => ({ inputs, key: JSON.stringify(inputs) });

class GalleryWidget extends WidgetType {
  constructor(
    private drawn: Drawn,
    /** The cursor is in it: drawn with an outline. */
    private selected: boolean,
    /**
     * Whether galleries are on and how they count pictures sharing a line, asked when a drag starts: the
     * grips outlive a change of those settings, which leaves this gallery as it is drawn.
     */
    private galleries: () => Galleries,
  ) {
    super();
  }

  private get key(): string { return this.drawn.key; }

  eq(o: GalleryWidget) {
    // Position is left out on purpose: typing above a gallery must not rebuild it.
    return o.key === this.key && o.selected === this.selected;
  }

  /** Selecting or leaving a gallery only changes its outline: keep the laid-out pictures. */
  updateDOM(dom: HTMLElement) {
    if (keyByDom.get(dom) !== this.key) return false;
    dom.classList.toggle(SELECTED, this.selected);
    return true;
  }

  /** Lets the editor size its height map correctly before the widget is rendered. */
  get estimatedHeight() {
    return heightCache.get(this.key) ?? -1;
  }

  toDOM(view: EditorView) {
    const { pictures, settings } = this.drawn.inputs;
    const key = this.key;
    // Made in the editor's document, so its layout is on that window's clock from the start.
    const wrap = divIn(view.dom);
    wrap.className = "patchwork-gallery";
    wrap.classList.toggle(SELECTED, this.selected);
    keyByDom.set(wrap, key);

    const aspects: number[] = [];
    let mounted: Mounted | undefined;
    const cells = pictures.map((p, i) => {
      const cell = createDiv();
      cell.className = "patchwork-cell";
      const img = createEl("img");
      img.draggable = false;
      const cacheKey = p.path ?? p.target;
      aspects.push(aspectCache.get(cacheKey) ?? NaN);
      if (p.src !== null) img.src = p.src;
      markInverted(img, p.target);
      if (p.caption) img.dataset.patchworkCaption = p.caption;
      // Screen readers hear the caption once, from the picture: the caption drawn on the page is hidden.
      img.alt = p.caption ?? "";
      img.addEventListener("load", () => {
        if (img.naturalWidth && img.naturalHeight) {
          aspects[i] = img.naturalWidth / img.naturalHeight;
          aspectCache.set(cacheKey, aspects[i]);
          mounted?.relayout();
        }
      });
      cell.appendChild(img);
      // Drag the picture out, into another gallery or to another gap of this one (PAT-151).
      addCellGrip(cell, this.galleries);
      return cell;
    });

    // Clicking an image opens the lightbox (see lightbox.ts); the toolbar offers the editor panel and
    // the plain source. It is shown on hover, and always on touch devices.
    const toolbar = createToolbar({
      onEdit: () => { const at = drawnAt(wrap); if (at) requestEdit(at); },
      onSource: () => { const at = drawnAt(wrap); if (at) showGalleryLines(view, at.pos); },
      onSettings: (anchor) => requestSettings({ anchor, kind: "gallery", view }),
    });

    // Lay out synchronously, before the widget is attached, using the editor's width and any
    // cached aspect ratios, so the first measurement is already correct.
    mounted = mountRows(wrap, {
      settings,
      cells,
      getAspect: (i) => aspects[i],
      getCrop: (i) => pictures[i].crop,
      getFocus: (i) => pictures[i].focus,
      getCaption: (i) => pictures[i].caption,
      keep: [toolbar],
      // Not the gallery, which has an outline while it is selected.
      follow: view.scrollDOM,
      initialWidth: widthByView.get(view) || view.contentDOM.clientWidth,
      onLayout: (total, width) => {
        widthByView.set(view, width);
        heightCache.set(key, total);
        view.requestMeasure();
      },
    });
    mountedByDom.set(wrap, mounted);
    return wrap;
  }

  destroy(dom: HTMLElement) { mountedByDom.get(dom)?.dispose(); }
  ignoreEvent() { return true; }
}

/** Obsidian's Live Preview switch for this editor; Source mode is the editor with it off. */
const isLivePreview = (state: EditorState) => state.field(editorLivePreviewField, false) ?? true;

const stackedLine = Decoration.line({ class: "patchwork-stacked" });

/** A gallery of the note: its lines, and what it is drawn from. */
interface Gallery extends Drawn { run: ImageRun }

/** What a version of the note draws: its galleries, each with what it is drawn from, and its stacked pictures. */
interface Scan {
  /** Path of the note this editor shows: links were resolved from there. */
  sourcePath: string;
  galleries: readonly Gallery[];
  stacked: readonly number[];
}

/** Path of the note an editor shows, or "" while it shows none. */
const notePath = (state: EditorState): string => state.field(editorInfoField, false)?.file?.path ?? "";

interface GalleryState {
  /** Null when nothing is drawn: Patchwork is off, the note turns it off, or the editor is in Source mode. */
  scan: Scan | null;
  deco: DecorationSet;
  /** Drawn galleries, for the arrow keys and typing. */
  drawn: DrawnBlock[];
  /** A position in the gallery whose lines are shown on request, while the cursor stays in it. */
  revealed: number | null;
}

const EMPTY: GalleryState = { scan: null, deco: Decoration.none, drawn: [], revealed: null };

export function galleryField(app: App, getSettings: () => PatchworkSettings): Extension {
  const galleries = () => galleriesWhenOn(getSettings());
  /**
   * Read the note for galleries and what each is drawn from: once per change of its text, mode, settings,
   * path or the vault's files (`rereadGalleries`), not on a cursor move.
   */
  const scan = (state: EditorState): Scan | null => {
    try {
      const plugin = getSettings();
      if (!plugin.enabled || !isLivePreview(state)) return null;
      const lines = docLines(state.doc);
      if (isDisabledByFrontmatter(lines)) return null;
      // The note's own gallery settings (its properties), read from its text so an edit shows at once.
      const settings = galleryRowSettings(withNoteGallery(plugin, noteGalleryOverridesFromLines(lines)));
      const sourcePath = notePath(state);
      const { runs, stacked } = docRuns(state.doc, plugin.sameLine);
      const picture = (e: ImageEmbed): PictureInputs => {
        return {
          target: e.target,
          path: resolveImage(app, e.target, sourcePath)?.path ?? null,
          src: pictureSrc(app, e, sourcePath),
          focus: e.params.focus,
          crop: cropAspect(e.params.crop),
          caption: shownCaption(e.params.caption),
        };
      };
      return { sourcePath, stacked, galleries: runs.map((run) => ({ run, ...drawnFrom({ pictures: run.embeds.map(picture), settings }) })) };
    } catch (e) { console.warn("Patchwork: failed to read galleries", e); return null; }
  };
  /** Draw the scanned galleries, the one holding the cursor selected (or shown as lines, on request). */
  const build = (state: EditorState, found: Scan | null, revealed: number | null): GalleryState => {
    if (!found) return EMPTY;
    const ranges: Range<Decoration>[] = [];
    const drawn: DrawnBlock[] = [];
    let keep: number | null = null;
    try {
      const { stacked } = found;
      const sel = state.selection.ranges;
      // Plain stacked images (pw:solo and leftovers) get the same spacing as a gallery block.
      for (const line of stacked) ranges.push(stackedLine.range(state.doc.line(line + 1).from));
      for (const gallery of found.galleries) {
        const { run } = gallery;
        const from = state.doc.line(run.startLine + 1).from;
        const to = state.doc.line(run.endLine + 1).to;
        const inside = touches(sel, from, to);
        // Lines shown on request stay shown while the cursor is in them.
        if (inside && revealed !== null && revealed >= from && revealed <= to) { keep = revealed; continue; }
        drawn.push({ startLine: run.startLine, endLine: run.endLine, from, to });
        ranges.push(Decoration.replace({ widget: new GalleryWidget(gallery, inside, galleries), block: true }).range(from, to));
      }
    } catch (e) { console.warn("Patchwork: failed to build gallery decorations", e); }
    return { scan: found, deco: Decoration.set(ranges, true), drawn, revealed: keep };
  };
  const field = StateField.define<GalleryState>({
    create: (state) => build(state, scan(state), null),
    update(value, tr) {
      let revealed = value.revealed === null ? null : tr.changes.mapPos(value.revealed);
      for (const e of tr.effects) if (e.is(revealGallery)) revealed = e.value;
      const modeChanged = isLivePreview(tr.startState) !== isLivePreview(tr.state);
      // The note was renamed or moved: its links may point at other files from there.
      const moved = value.scan !== null && value.scan.sourcePath !== notePath(tr.state);
      const rescan = modeChanged || moved || tr.docChanged || tr.effects.some((e) => e.is(refreshGalleries));
      // A cursor move only changes which gallery is selected: the note is not read again (PAT-168).
      if (rescan) return build(tr.state, scan(tr.state), revealed);
      return tr.selection || revealed !== value.revealed ? build(tr.state, value.scan, revealed) : value;
    },
    provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
  });
  return [
    field,
    drawsGalleries.from(field, (v) => (v.scan?.galleries.length ?? 0) > 0),
    EditorState.transactionFilter.of((tr) => keepDrawn(tr, tr.startState.field(field, false)?.drawn ?? [])),
    Prec.high(keymap.of([{ key: "Enter", run: (view) => editSelected(view, view.state.field(field, false)?.drawn ?? []) }])),
  ];
}

/** The drawn gallery holding the whole selection, if any. */
function selectedGallery(sel: EditorSelection, drawn: readonly DrawnBlock[]): DrawnBlock | undefined {
  if (sel.ranges.length !== 1) return undefined;
  return drawn.find((b) => sel.main.from >= b.from && sel.main.to <= b.to);
}

/**
 * Keeps the keyboard working with drawn galleries (PAT-142). Up and Down stop on a gallery instead of
 * jumping over it, so it is selected. Typing or deleting in a selected gallery shows its lines instead
 * of changing text the user cannot see. A selection reaching beyond the gallery edits as usual, and so do
 * Patchwork's own edits, whose result shows in the drawn gallery (PAT-204).
 */
function keepDrawn(tr: Transaction, drawn: readonly DrawnBlock[]): Transaction | TransactionSpec {
  if (!drawn.length) return tr;
  const before = tr.startState.selection;
  if (tr.docChanged && isTyping(tr.annotation(Transaction.userEvent))) {
    const g = selectedGallery(before, drawn);
    if (g) return { effects: revealGallery.of(g.from), selection: before, scrollIntoView: true };
    return tr;
  }
  return stepOnto(tr, drawn);
}

/** Up or Down over one of `blocks`, which the editor would jump past, stops on it instead. */
export function stepOnto(tr: Transaction, blocks: readonly DrawnBlock[]): Transaction | TransactionSpec {
  if (tr.docChanged || !tr.selection || tr.annotation(Transaction.userEvent) !== "select") return tr;
  const before = tr.startState.selection;
  const after = tr.newSelection;
  if (before.ranges.length !== 1 || after.ranges.length !== 1 || !before.main.empty || !after.main.empty) return tr;
  const doc = tr.startState.doc;
  const to = stepOntoBlock(doc.lineAt(before.main.head).number - 1, doc.lineAt(after.main.head).number - 1, blocks);
  return to === null ? tr : { selection: { anchor: to }, scrollIntoView: true, userEvent: "select" };
}

/** Enter on a selected gallery opens the editor dialog for it. */
function editSelected(view: EditorView, drawn: readonly DrawnBlock[]): boolean {
  const g = selectedGallery(view.state.selection, drawn);
  if (!g) return false;
  requestEdit({ view, pos: g.from });
  return true;
}
