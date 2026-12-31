// Live Preview: a collage stays drawn while the cursor is in it, as a gallery does (PAT-284). Obsidian draws a
// collage's callout as a block, and shows its lines instead as soon as the cursor touches it. It keeps the
// block it had, so this puts that same one back, with nothing drawn again. The drawing is in `collage/`.
import { type App, Component, MarkdownRenderer } from "obsidian";
import { type EditorState, type Extension, Prec, type Range, StateField, Transaction } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { type DrawnBlock, touches } from "../core/block";
import { isDisabledByFrontmatter } from "../core/noteSettings";
import { isTyping } from "../core/textChange";
import { divIn, followWindow } from "../dom";
import { noteIn } from "../obsidian";
import { docIndex } from "./docLines";
import { drawnAt } from "./drawnPlace";
import { isLivePreview, revealLines, SELECTED, selectedBlockKeys } from "./selectedBlock";

/** The block Obsidian puts a callout in, in the editor. */
const CALLOUT_BLOCK = "cm-embed-block cm-callout";

/** What lets go of a collage drawn here. By element, because an unchanged collage keeps its element while the widget object is replaced. */
const releases = new WeakMap<HTMLElement, () => void>();

/**
 * A collage drawn as Obsidian would, for when Obsidian has no block of it to put back: its text changed under the
 * cursor by something other than typing, such as Undo. Used until Obsidian has drawn it, once the cursor leaves.
 */
class CollageWidget extends WidgetType {
  constructor(private app: App, private text: string, private sourcePath: string) { super(); }

  eq(o: CollageWidget) { return o.text === this.text && o.sourcePath === this.sourcePath; }

  toDOM(view: EditorView) {
    const block = divIn(view.dom);
    block.className = CALLOUT_BLOCK;
    const body = divIn(view.dom);
    body.className = "markdown-rendered";
    block.appendChild(body);
    const parts = new Component();
    parts.load();
    void MarkdownRenderer.render(this.app, this.text, body, this.sourcePath, parts);
    // Not `block`, which gets the outline (see `followWindow`).
    const unfollow = followWindow(body, (win) => {
      const sizes = new win.ResizeObserver(() => view.requestMeasure());
      sizes.observe(block);
      return () => sizes.disconnect();
    });
    releases.set(block, () => { unfollow(); parts.unload(); });
    return block;
  }

  destroy(dom: HTMLElement) { releases.get(dom)?.(); }
  ignoreEvent() { return true; }
}

/** A collage with the cursor in it, and what draws it. */
interface Held extends DrawnBlock { widget: WidgetType }

interface CollageState {
  /** Drawn collages, by Obsidian or here, for the keys. */
  drawn: readonly DrawnBlock[];
  held: readonly Held[];
  deco: DecorationSet;
  /** A position in the collage whose lines are shown, while the cursor stays in it. */
  revealed: number | null;
}

const EMPTY: CollageState = { drawn: [], held: [], deco: Decoration.none, revealed: null };

/** What drew the collage now on `from` to `to` before the change `tr`, if its text is the same: Obsidian's block of it, else ours. */
function drawnBefore(tr: Transaction, before: CollageState, from: number, to: number): WidgetType | undefined {
  const { startState } = tr;
  const back = tr.changes.invertedDesc;
  const start = back.mapPos(from, 1), end = back.mapPos(to, -1);
  if (end - start !== to - from || startState.doc.sliceString(start, end) !== tr.state.doc.sliceString(from, to)) return undefined;
  let found: WidgetType | undefined;
  for (const set of startState.facet(EditorView.decorations)) {
    // Blocks never come from a function: the editor does not allow it.
    if (typeof set === "function" || set === before.deco) continue;
    set.between(start, start, (f, t, deco) => {
      const { widget, block } = deco.spec as { widget?: unknown; block?: boolean };
      if (f === start && t === end && block && widget instanceof WidgetType) found = widget;
    });
  }
  return found ?? before.held.find((h) => h.from === start && h.to === end)?.widget;
}

function safely(build: () => CollageState): CollageState {
  try { return build(); } catch (e) { console.warn("Patchwork: failed to keep a collage drawn", e); return EMPTY; }
}

export function collageField(app: App): Extension {
  const build = (state: EditorState, before: CollageState, tr?: Transaction): CollageState => {
    const { doc } = state;
    const index = docIndex(doc);
    if (!index.collageList.length || !isLivePreview(state) || isDisabledByFrontmatter(index.lines)) return EMPTY;
    let asked = before.revealed;
    if (tr && asked !== null) asked = tr.changes.mapPos(asked);
    for (const e of tr?.effects ?? []) if (e.is(revealLines)) asked = e.value;
    const typed = !!tr?.docChanged && isTyping(tr.annotation(Transaction.userEvent));
    const drawn: DrawnBlock[] = [];
    const held: Held[] = [];
    let revealed: number | null = null;
    for (const { start, end } of index.collageList) {
      const from = doc.line(start + 1).from, to = doc.line(end + 1).to;
      const block = { startLine: start, endLine: end, from, to };
      if (touches(state.selection.ranges, from, to)) {
        if (asked !== null && asked >= from && asked <= to) { revealed = asked; continue; }
        // Written by hand, a collage stays text until the cursor leaves it.
        if (typed) { revealed = from; continue; }
        const widget = (tr && drawnBefore(tr, before, from, to)) ?? new CollageWidget(app, doc.sliceString(from, to), noteIn(state)?.file?.path ?? "");
        held.push({ ...block, widget });
      }
      drawn.push(block);
    }
    const ranges: Range<Decoration>[] = held.map(({ widget, from, to }) => Decoration.replace({ widget, block: true }).range(from, to));
    return { drawn, held, deco: Decoration.set(ranges), revealed };
  };
  const field = StateField.define<CollageState>({
    create: (state) => safely(() => build(state, EMPTY)),
    update(value, tr) {
      // Also on any effect: Obsidian draws a collage under the cursor while the editor has no focus, and takes it away by one.
      const same = !tr.docChanged && !tr.selection && !tr.effects.length && isLivePreview(tr.startState) === isLivePreview(tr.state);
      if (same) return value;
      return safely(() => build(tr.state, value, tr));
    },
    // Last, so that Obsidian's own block of the collage goes first where it draws one.
    provide: (f) => Prec.lowest(EditorView.decorations.from(f, (v) => v.deco)),
  });
  /** The outline: on the element, because the block that draws it is Obsidian's. */
  const outline = EditorView.updateListener.of((u) => {
    if (!u.docChanged && !u.viewportChanged && u.startState.field(field, false) === u.state.field(field)) return;
    const { held } = u.state.field(field);
    u.view.contentDOM.querySelectorAll<HTMLElement>(".cm-embed-block.cm-callout").forEach((el) => {
      const pos = drawnAt(el)?.pos;
      el.classList.toggle(SELECTED, held.some((h) => h.from === pos));
    });
  });
  return [field, outline, selectedBlockKeys((state) => state.field(field, false)?.drawn ?? [])];
}
