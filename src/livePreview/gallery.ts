// Live Preview auto-gallery: a StateField block widget that replaces a run of consecutive
// image lines with justified rows, and shows the plain source while the cursor is in the run.
import { App, TFile } from "obsidian";
import { EditorState, StateEffect, StateField, Range } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { findImageRuns, isDisabledByFrontmatter, type ImageEmbed } from "../core/params";
import type { PatchworkSettings } from "../core/settings";
import { mountRows, type Mounted } from "../gallery/layout";
import { requestEdit, requestSettings, revealSource } from "../ui/editBridge";
import { createToolbar } from "../ui/toolbar";

/** Dispatched to every editor when the settings change, so galleries are rebuilt with the new values. */
export const refreshGalleries = StateEffect.define<null>();

// Module-level caches so a widget that is destroyed and recreated while scrolling comes back
// at exactly the right size. Without them the editor measures a wrong height on every
// recreation and keeps correcting its scroll position.
const aspectCache = new Map<string, number>(); // resolved file path -> aspect ratio
const heightCache = new Map<string, number>(); // run key -> last laid-out height
let lastWidth = 0;

class GalleryWidget extends WidgetType {
  private mounted?: Mounted;
  private key: string;

  constructor(
    private app: App,
    private settings: PatchworkSettings,
    private from: number,
    private embeds: ImageEmbed[],
  ) {
    super();
    this.key = JSON.stringify([embeds.map((e) => [e.target, e.params.focus]), settings.maxPerRow, settings.gap, settings.radius]);
  }

  eq(o: GalleryWidget) {
    return o.from === this.from && o.key === this.key;
  }

  /** Lets the editor size its height map correctly before the widget is rendered. */
  get estimatedHeight() {
    return heightCache.get(this.key) ?? -1;
  }

  toDOM(view: EditorView) {
    const wrap = document.createElement("div");
    wrap.className = "pthwk-gallery";

    const src = this.app.workspace.getActiveFile()?.path ?? "";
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
      const file = this.app.metadataCache.getFirstLinkpathDest(name, src);
      const cacheKey = file instanceof TFile ? file.path : name;
      cacheKeys.push(cacheKey);
      aspects.push(aspectCache.get(cacheKey) ?? NaN);
      if (file instanceof TFile) img.src = this.app.vault.getResourcePath(file);
      if (e.params.caption) img.dataset.pthwkCaption = e.params.caption;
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
      onEdit: () => requestEdit({ view, pos: this.from }),
      onSource: () => revealSource({ view, pos: this.from }),
      onSettings: (anchor) => requestSettings({ anchor, kind: "gallery", view }),
    });

    // Lay out synchronously, before the widget is attached, using the editor's width and any
    // cached aspect ratios, so the first measurement is already correct.
    mounted = mountRows(wrap, {
      settings: this.settings,
      cells,
      getAspect: (i) => aspects[i],
      getFocus: (i) => this.embeds[i].params.focus,
      keep: [toolbar],
      initialWidth: lastWidth || view.contentDOM.clientWidth,
      onLayout: (total, width) => {
        lastWidth = width;
        heightCache.set(this.key, total);
        view.requestMeasure();
      },
    });
    this.mounted = mounted;
    return wrap;
  }

  destroy() { this.mounted?.dispose(); }
  ignoreEvent() { return true; }
}

const stackedLine = Decoration.line({ class: "pthwk-stacked" });

export function galleryField(app: App, getSettings: () => PatchworkSettings) {
  const build = (state: EditorState): DecorationSet => {
    const ranges: Range<Decoration>[] = [];
    try {
      const settings = getSettings();
      if (!settings.enabled) return Decoration.none;
      const lines: string[] = [];
      for (let i = 1; i <= state.doc.lines; i++) lines.push(state.doc.line(i).text);
      if (isDisabledByFrontmatter(lines)) return Decoration.none;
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
        ranges.push(Decoration.replace({ widget: new GalleryWidget(app, settings, from, run.embeds), block: true }).range(from, to));
      }
    } catch (e) { console.warn("Patchwork: failed to build gallery decorations", e); }
    return Decoration.set(ranges, true);
  };
  return StateField.define<DecorationSet>({
    create: build,
    update(value, tr) { return tr.docChanged || tr.selection || tr.effects.some((e) => e.is(refreshGalleries)) ? build(tr.state) : value; },
    provide: (f) => EditorView.decorations.from(f),
  });
}

/** Debug helper: reports how a collage callout is built in the live DOM. */
export function describeCalloutDom(): string {
  const lines = Array.from(document.querySelectorAll(".cm-content .HyperMD-callout, .cm-content .cm-callout"));
  if (!lines.length) return "No callout lines found in an editor. Open note 22 in Live Preview with the cursor outside the callout.";
  const first = lines[0] as HTMLElement;
  const chain: string[] = [];
  for (let el: HTMLElement | null = first; el && !el.classList.contains("cm-content"); el = el.parentElement)
    chain.push(`${el.tagName.toLowerCase()}.${Array.from(el.classList).join(".")}`);
  return [`callout line elements: ${lines.length}`, `first line chain (inner to outer): ${chain.join("  <  ")}`].join("\n");
}
