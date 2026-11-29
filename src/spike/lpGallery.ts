// SPIKE (throwaway): proves a StateField block widget can lay out a run of
// consecutive image lines in Live Preview, and reveals source when the cursor is in it.
import { App, TFile } from "obsidian";
import { EditorState, StateField, Range } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, WidgetType } from "@codemirror/view";

const WIKI = /^!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]\s*$/;
const MD = /^!\[[^\]]*\]\(([^)]+)\)\s*$/;

interface Run { from: number; to: number; links: string[] }

export function findRuns(state: EditorState): Run[] {
  const runs: Run[] = [];
  const doc = state.doc;
  let inFence = false;
  let inFront = doc.lines > 0 && doc.line(1).text.trim() === "---";
  let cur: { from: number; to: number; links: string[] } | null = null;
  const flush = () => { if (cur && cur.links.length >= 2) runs.push(cur); cur = null; };
  for (let i = 1; i <= doc.lines; i++) {
    const line = doc.line(i);
    const t = line.text;
    if (inFront) { if (i > 1 && t.trim() === "---") inFront = false; continue; }
    if (/^\s*(```|~~~)/.test(t)) { inFence = !inFence; flush(); continue; }
    if (inFence) continue;
    const m = WIKI.exec(t) ?? MD.exec(t);
    if (m) {
      const link = m[1].trim();
      if (cur) { cur.to = line.to; cur.links.push(link); }
      else cur = { from: line.from, to: line.to, links: [link] };
    } else flush();
  }
  flush();
  return runs;
}

class GalleryWidget extends WidgetType {
  constructor(private app: App, private from: number, private links: string[]) { super(); }
  eq(o: GalleryWidget) { return o.from === this.from && o.links.join("|") === this.links.join("|"); }
  toDOM(view: EditorView) {
    const wrap = document.createElement("div");
    wrap.className = "pthwk-spike-gallery";
    const src = this.app.workspace.getActiveFile()?.path ?? "";
    for (const link of this.links) {
      const file = this.app.metadataCache.getFirstLinkpathDest(decodeURI(link), src);
      const img = document.createElement("img");
      if (file instanceof TFile) img.src = this.app.vault.getResourcePath(file);
      img.addEventListener("load", () => { img.style.flexGrow = String(img.naturalWidth / img.naturalHeight); });
      wrap.appendChild(img);
    }
    wrap.addEventListener("mousedown", (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.from } });
      view.focus();
    });
    return wrap;
  }
  ignoreEvent() { return true; }
}

export function galleryField(app: App) {
  const build = (state: EditorState): DecorationSet => {
    const ranges: Range<Decoration>[] = [];
    try {
      const sel = state.selection.ranges;
      for (const run of findRuns(state)) {
        // Cursor or selection touching the run: show plain source.
        if (sel.some((r) => r.from <= run.to + 1 && r.to >= run.from - 1)) continue;
        ranges.push(Decoration.replace({ widget: new GalleryWidget(app, run.from, run.links), block: true }).range(run.from, run.to));
      }
    } catch (e) { console.warn("Patchwork spike: failed to build decorations", e); }
    return Decoration.set(ranges, true);
  };
  return StateField.define<DecorationSet>({
    create: build,
    update(value, tr) { return tr.docChanged || tr.selection ? build(tr.state) : value; },
    provide: (f) => EditorView.decorations.from(f),
  });
}

/** Reports how a collage callout is built in the live DOM (to decide CSS-only vs widget). */
export function describeCalloutDom(): string {
  const lines = Array.from(document.querySelectorAll(".cm-content .HyperMD-callout, .cm-content .cm-callout"));
  if (!lines.length) return "No callout lines found in an editor. Open note 22 in Live Preview with the cursor outside the callout.";
  const first = lines[0] as HTMLElement;
  const chain: string[] = [];
  for (let el: HTMLElement | null = first; el && !el.classList.contains("cm-content"); el = el.parentElement)
    chain.push(`${el.tagName.toLowerCase()}.${Array.from(el.classList).join(".")}`);
  const widgetCallout = document.querySelectorAll(".cm-content .cm-embed-block .callout, .cm-content .callout").length;
  return [
    `callout line elements: ${lines.length}`,
    `first line chain (inner to outer): ${chain.join("  <  ")}`,
    `rendered .callout widgets in editor: ${widgetCallout}`,
    `image embeds inside first line: ${first.querySelectorAll(".internal-embed, img").length}`,
  ].join("\n");
}
