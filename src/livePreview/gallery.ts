// Live Preview auto-gallery: a StateField block widget that replaces a run of consecutive
// image lines with justified rows, and shows the plain source while the cursor is in the run.
import { App, TFile } from "obsidian";
import { EditorState, StateField, Range } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { findImageRuns, type ImageEmbed } from "../core/params";
import { layoutRows, type RowOptions } from "../core/rows";

export interface GallerySettings {
  targetHeight: number;
  maxPerRow: number;
  gap: number;
  radius: number;
  sameLine: boolean;
}

export const DEFAULT_GALLERY_SETTINGS: GallerySettings = {
  targetHeight: 240,
  maxPerRow: 4,
  gap: 6,
  radius: 4,
  sameLine: false,
};

// Module-level caches so a widget that is destroyed and recreated while scrolling comes back
// at exactly the right size. Without them the editor measures a wrong height on every
// recreation and keeps correcting its scroll position.
const aspectCache = new Map<string, number>(); // resolved file path -> aspect ratio
const heightCache = new Map<string, number>(); // run key -> last laid-out height
let lastWidth = 0;

class GalleryWidget extends WidgetType {
  private ro?: ResizeObserver;
  private key: string;

  constructor(
    private app: App,
    private settings: GallerySettings,
    private from: number,
    private embeds: ImageEmbed[],
  ) {
    super();
    this.key = JSON.stringify([embeds.map((e) => [e.target, e.params.focus]), settings.targetHeight, settings.maxPerRow, settings.gap]);
  }

  eq(o: GalleryWidget) {
    return o.from === this.from && o.key === this.key;
  }

  /** Lets the editor size its height map correctly before the widget is rendered. */
  get estimatedHeight() {
    return heightCache.get(this.key) ?? -1;
  }

  toDOM(view: EditorView) {
    const s = this.settings;
    const wrap = document.createElement("div");
    wrap.className = "pthwk-gallery";
    wrap.style.setProperty("--pthwk-gap", `${s.gap}px`);
    wrap.style.setProperty("--pthwk-radius", `${s.radius}px`);

    const src = this.app.workspace.getActiveFile()?.path ?? "";
    const paths: string[] = [];
    const aspects: number[] = [];
    const cells = this.embeds.map((e, i) => {
      const cell = document.createElement("div");
      cell.className = "pthwk-cell";
      const img = document.createElement("img");
      img.draggable = false;
      let name = e.target;
      try { name = decodeURI(e.target); } catch { /* keep as written */ }
      const file = this.app.metadataCache.getFirstLinkpathDest(name, src);
      const cacheKey = file instanceof TFile ? file.path : name;
      paths.push(cacheKey);
      aspects.push(aspectCache.get(cacheKey) ?? NaN);
      if (file instanceof TFile) img.src = this.app.vault.getResourcePath(file);
      if (e.params.caption) img.dataset.pthwkCaption = e.params.caption;
      const f = e.params.focus;
      if (f) img.style.objectPosition = `${f.x}% ${f.y}%`;
      img.addEventListener("load", () => {
        if (img.naturalWidth && img.naturalHeight) {
          aspects[i] = img.naturalWidth / img.naturalHeight;
          aspectCache.set(cacheKey, aspects[i]);
          schedule();
        }
      });
      cell.appendChild(img);
      return cell;
    });

    let editBtn: HTMLButtonElement | undefined;
    let lastKey = "";
    let raf = 0;
    const layout = (width: number) => {
      const key = `${width}|${aspects.join(",")}`;
      if (key === lastKey) return false; // only width or aspect changes need a relayout
      lastKey = key;
      const opts: RowOptions = { width, gap: s.gap, targetHeight: s.targetHeight, maxPerRow: s.maxPerRow };
      const rows = layoutRows(aspects, opts);
      const total = rows.reduce((sum, r) => sum + r.height, 0) + s.gap * Math.max(0, rows.length - 1);
      // Fix the height explicitly so the content can never change the block's size by itself.
      wrap.style.height = `${total}px`;
      wrap.replaceChildren(...rows.map((r) => {
        const rowEl = document.createElement("div");
        rowEl.className = "pthwk-row";
        rowEl.style.height = `${r.height}px`;
        r.indices.forEach((idx, j) => {
          cells[idx].style.width = `${r.widths[j]}px`;
          rowEl.appendChild(cells[idx]);
        });
        return rowEl;
      }));
      if (editBtn) wrap.appendChild(editBtn);
      heightCache.set(this.key, total);
      return true;
    };
    const doLayout = () => {
      raf = 0;
      const width = Math.floor(wrap.clientWidth);
      if (width <= 0) return;
      lastWidth = width;
      if (layout(width)) view.requestMeasure();
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(doLayout); };

    // Lay out synchronously, before the widget is attached, using the editor's width and any
    // cached aspect ratios, so the first measurement is already correct.
    const initialWidth = Math.floor(lastWidth || view.contentDOM.clientWidth);
    if (initialWidth > 0) layout(initialWidth);
    else wrap.replaceChildren(...cells);
    this.ro = new ResizeObserver(schedule);
    this.ro.observe(wrap);
    schedule();

    // Clicking an image opens the lightbox (see lightbox.ts). This small button reveals the
    // plain source for editing; it is shown on hover, and always on touch devices.
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "pthwk-edit-btn";
    edit.setAttribute("aria-label", "Edit gallery source");
    edit.textContent = "</>";
    edit.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      view.dispatch({ selection: { anchor: this.from } });
      view.focus();
    });
    editBtn = edit;
    wrap.appendChild(edit);
    return wrap;
  }

  destroy() { this.ro?.disconnect(); }
  ignoreEvent() { return true; }
}

export function galleryField(app: App, getSettings: () => GallerySettings) {
  const build = (state: EditorState): DecorationSet => {
    const ranges: Range<Decoration>[] = [];
    try {
      const settings = getSettings();
      const lines: string[] = [];
      for (let i = 1; i <= state.doc.lines; i++) lines.push(state.doc.line(i).text);
      const sel = state.selection.ranges;
      for (const run of findImageRuns(lines, settings.sameLine)) {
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
    update(value, tr) { return tr.docChanged || tr.selection ? build(tr.state) : value; },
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
