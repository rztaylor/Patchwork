// Live Preview auto-gallery: a StateField block widget that replaces a run of consecutive
// image lines with justified rows, and shows the plain source while the cursor is in the run.
// Source mode shows the note as text, so it gets no galleries.
import { App, TFile, editorInfoField, editorLivePreviewField } from "obsidian";
import { EditorState, StateEffect, StateField, Range } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { cropAspect, findImageRuns, isDisabledByFrontmatter, type ImageEmbed } from "../core/params";
import { noteGalleryOverridesFromLines, withNoteGallery } from "../core/noteSettings";
import { shownCaption } from "../core/caption";
import type { PatchworkSettings } from "../core/settings";
import { mountRows, type Mounted } from "../gallery/layout";
import { requestEdit, requestSettings, revealSourceMode } from "../ui/editBridge";
import { createToolbar } from "../ui/toolbar";

/** Dispatched to every editor when the settings change, so galleries are rebuilt with the new values. */
export const refreshGalleries = StateEffect.define<null>();

// Module-level caches so a widget that is destroyed and recreated while scrolling comes back
// at exactly the right size. Without them the editor measures a wrong height on every
// recreation and keeps correcting its scroll position.
const aspectCache = new Map<string, number>(); // resolved file path -> aspect ratio
const heightCache = new Map<string, number>(); // run key -> last laid-out height
let lastWidth = 0;
// Keyed by DOM, because an unchanged gallery keeps its element while the widget object is replaced.
const mountedByDom = new WeakMap<HTMLElement, Mounted>();

class GalleryWidget extends WidgetType {
  private key: string;

  constructor(
    private app: App,
    private settings: PatchworkSettings,
    private embeds: ImageEmbed[],
    /** Path of the note this editor shows: links are resolved from there. */
    private sourcePath: string,
  ) {
    super();
    this.key = JSON.stringify([sourcePath, embeds.map((e) => [e.target, e.params.focus, e.params.crop, e.params.caption]), settings.maxPerRow, settings.rowHeight, settings.gap, settings.radius, settings.frame, settings.frameColor, settings.galleryCaptions]);
  }

  eq(o: GalleryWidget) {
    // Position is left out on purpose: typing above a gallery must not rebuild it.
    return o.key === this.key;
  }

  /** Lets the editor size its height map correctly before the widget is rendered. */
  get estimatedHeight() {
    return heightCache.get(this.key) ?? -1;
  }

  toDOM(view: EditorView) {
    const wrap = document.createElement("div");
    wrap.className = "pthwk-gallery";

    const aspects: number[] = [];
    const cacheKeys: string[] = [];
    let mounted: Mounted | undefined;
    const cells = this.embeds.map((e, i) => {
      const cell = document.createElement("div");
      cell.className = "pthwk-cell";
      const img = document.createElement("img");
      img.draggable = false;
      let name = e.target;
      try { name = decodeURI(e.target); } catch { /* keep as written */ }
      const file = this.app.metadataCache.getFirstLinkpathDest(name, this.sourcePath);
      const cacheKey = file instanceof TFile ? file.path : name;
      cacheKeys.push(cacheKey);
      aspects.push(aspectCache.get(cacheKey) ?? NaN);
      if (file instanceof TFile) img.src = this.app.vault.getResourcePath(file);
      if (e.params.caption) img.dataset.pthwkCaption = e.params.caption;
      // Screen readers hear the caption once, from the picture: the caption drawn on the page is hidden.
      img.alt = shownCaption(e.params.caption) ?? "";
      img.addEventListener("load", () => {
        if (img.naturalWidth && img.naturalHeight) {
          aspects[i] = img.naturalWidth / img.naturalHeight;
          aspectCache.set(cacheKey, aspects[i]);
          mounted?.relayout();
        }
      });
      cell.appendChild(img);
      return cell;
    });

    // Clicking an image opens the lightbox (see lightbox.ts); the toolbar offers the editor panel and
    // the plain source. It is shown on hover, and always on touch devices.
    const toolbar = createToolbar({
      onEdit: () => requestEdit({ view, pos: view.posAtDOM(wrap) }),
      onSource: () => revealSourceMode(this.app, { view, pos: view.posAtDOM(wrap) }),
      onSettings: (anchor) => requestSettings({ anchor, kind: "gallery", view }),
    });

    // Lay out synchronously, before the widget is attached, using the editor's width and any
    // cached aspect ratios, so the first measurement is already correct.
    mounted = mountRows(wrap, {
      settings: this.settings,
      cells,
      getAspect: (i) => aspects[i],
      getCrop: (i) => cropAspect(this.embeds[i].params.crop),
      getFocus: (i) => this.embeds[i].params.focus,
      getCaption: (i) => shownCaption(this.embeds[i].params.caption),
      keep: [toolbar],
      initialWidth: lastWidth || view.contentDOM.clientWidth,
      onLayout: (total, width) => {
        lastWidth = width;
        heightCache.set(this.key, total);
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

const stackedLine = Decoration.line({ class: "pthwk-stacked" });

export function galleryField(app: App, getSettings: () => PatchworkSettings) {
  const build = (state: EditorState): DecorationSet => {
    const ranges: Range<Decoration>[] = [];
    try {
      const plugin = getSettings();
      if (!plugin.enabled || !isLivePreview(state)) return Decoration.none;
      const lines: string[] = [];
      for (let i = 1; i <= state.doc.lines; i++) lines.push(state.doc.line(i).text);
      if (isDisabledByFrontmatter(lines)) return Decoration.none;
      // The note's own gallery settings (its properties), read from its text so an edit shows at once.
      const settings = withNoteGallery(plugin, noteGalleryOverridesFromLines(lines));
      const sourcePath = state.field(editorInfoField, false)?.file?.path ?? "";
      const sel = state.selection.ranges;
      const stacked: number[] = [];
      const runs = findImageRuns(lines, settings.sameLine, stacked);
      // Plain stacked images (pw:solo and leftovers) get the same spacing as a gallery block.
      for (const line of stacked) ranges.push(stackedLine.range(state.doc.line(line + 1).from));
      for (const run of runs) {
        const from = state.doc.line(run.startLine + 1).from;
        const to = state.doc.line(run.endLine + 1).to;
        // Cursor or selection touching the run: show plain source.
        if (sel.some((r) => r.from <= to + 1 && r.to >= from - 1)) continue;
        ranges.push(Decoration.replace({ widget: new GalleryWidget(app, settings, run.embeds, sourcePath), block: true }).range(from, to));
      }
    } catch (e) { console.warn("Patchwork: failed to build gallery decorations", e); }
    return Decoration.set(ranges, true);
  };
  return StateField.define<DecorationSet>({
    create: build,
    update(value, tr) {
      const modeChanged = isLivePreview(tr.startState) !== isLivePreview(tr.state);
      return modeChanged || tr.docChanged || tr.selection || tr.effects.some((e) => e.is(refreshGalleries)) ? build(tr.state) : value;
    },
    provide: (f) => EditorView.decorations.from(f),
  });
}
