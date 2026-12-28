// Live Preview: the text after a floated picture wraps beside it (PAT-264). CSS floats the picture inside
// its line (styles.css). The editor keeps its own record of how tall each line is, and CSS that moves a
// line down (`clear`) is not in it, so clicks would land on the wrong line. Where a wrap ends, a spacer
// block as tall as the rest of the picture is put in instead: the editor measures it like any other block.
import { EditorState, type Extension, Prec, StateEffect, StateField, type Range, type Transaction } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, keymap, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";
import { editorLivePreviewField } from "obsidian";
import { touches } from "../core/block";
import { findFloatablePictures, galleriesWhenOn, type FloatablePicture } from "../core/float";
import { draggableLines } from "../core/drop";
import { findFloatWraps, type FloatWrap } from "../core/floatWrap";
import { isDisabledByFrontmatter } from "../core/noteSettings";
import type { PatchworkSettings } from "../core/settings";
import { divIn, followWindow } from "../dom";
import { drawFrom } from "../obsidian";
import { docIndex } from "./docLines";
import { refreshGalleries, stepOnto } from "./gallery";

/** The space left below a wrap that ends before its picture does. Kept while the note around it changes. */
interface Room {
  height: number;
  /** Its pictures float: not when the column is too narrow for text beside them. Taken to until they are drawn. */
  floats: boolean;
  /** How far the pictures reach below the top of their line; unknown until they have been drawn. */
  reach?: number;
  dom?: HTMLElement;
}
interface Wrap extends FloatWrap { /** Where the picture's line starts and ends. */ from: number; to: number; room: Room }

interface FloatState {
  /** The settings it was read with. */
  key: string;
  /** Every picture of the note that may float, whether it does or not. */
  pictures: readonly FloatablePicture[];
  /** Lines whose picture can be dragged to another place in the note. */
  draggable: ReadonlySet<number>;
  wraps: readonly Wrap[];
  deco: DecorationSet;
}

/** How far a picture not drawn yet is taken to reach, in pixels. */
const UNKNOWN_REACH = 1500;

const EMPTY: FloatState = { key: "", pictures: [], draggable: new Set(), wraps: [], deco: Decoration.none };

/** What was measured of a wrap's pictures. */
type Measured = Pick<Room, "height" | "floats">;
const setRooms = StateEffect.define<ReadonlyMap<Room, Measured>>();

class SpacerWidget extends WidgetType {
  constructor(private room: Room, private height: number) { super(); }
  eq(o: SpacerWidget) { return o.room === this.room && o.height === this.height; }
  get estimatedHeight() { return this.height; }
  toDOM(view: EditorView) {
    const dom = divIn(view.dom);
    dom.className = "patchwork-float-end";
    dom.setAttribute("aria-hidden", "true");
    this.updateDOM(dom);
    return dom;
  }
  updateDOM(dom: HTMLElement) {
    this.room.dom = dom;
    dom.setCssProps({ "--patchwork-float-room": `${this.height}px` });
    return true;
  }
  ignoreEvent() { return false; }
}

const aloneLine = Decoration.line({ class: "patchwork-float-line" });
const listLine = Decoration.line({ class: "patchwork-float-list" });

const isLivePreview = (state: EditorState) => state.field(editorLivePreviewField, false) ?? true;

function draw(state: EditorState, wraps: readonly Wrap[]): DecorationSet {
  const { doc } = state;
  const ranges: Range<Decoration>[] = [];
  for (const w of wraps) {
    // With the cursor on it the line shows its link, and needs its height.
    if (w.alone && w.room.floats && !touches(state.selection.ranges, w.from, w.to)) ranges.push(aloneLine.range(w.from));
    for (const l of w.lists) ranges.push(listLine.range(doc.line(l + 1).from));
    const widget = new SpacerWidget(w.room, w.room.height);
    ranges.push(w.end < doc.lines
      ? Decoration.widget({ widget, block: true, side: -1 }).range(doc.line(w.end + 1).from)
      : Decoration.widget({ widget, block: true, side: 1 }).range(doc.length));
  }
  return Decoration.set(ranges, true);
}

/** The settings that decide which pictures may float, and where. */
const keyOf = (settings: PatchworkSettings) => JSON.stringify([settings.floatWidth, galleriesWhenOn(settings)]);

function read(state: EditorState, settings: PatchworkSettings, tr?: Transaction, before?: readonly Wrap[]): FloatState {
  try {
    if (!isLivePreview(state)) return EMPTY;
    const index = docIndex(state.doc);
    const key = keyOf(settings);
    if (isDisabledByFrontmatter(index.lines)) return { ...EMPTY, key };
    const galleries = galleriesWhenOn(settings);
    const pictures = findFloatablePictures(index, settings.floatWidth, galleries);
    // A picture keeps its measured space through an edit, so nothing below it jumps while typing.
    const rooms = new Map<number, Room>();
    for (const w of before ?? []) if (tr) rooms.set(state.doc.lineAt(tr.changes.mapPos(w.from, 1)).from, w.room);
    const wraps = findFloatWraps(index, pictures).map((w) => {
      const { from, to } = state.doc.line(w.line + 1);
      return { ...w, from, to, room: rooms.get(from) ?? { height: 0, floats: true } };
    });
    return { key, pictures, draggable: draggableLines(index, pictures, galleries), wraps, deco: draw(state, wraps) };
  } catch (e) {
    console.warn("Patchwork: failed to read floated pictures", e);
    return EMPTY;
  }
}

/** Wrapping in Live Preview, and the field that holds the note's pictures that may float. */
export function floatWrapField(getSettings: () => PatchworkSettings) {
  return StateField.define<FloatState>({
    create: (state) => read(state, getSettings()),
    update(value, tr) {
      // Galleries are also read again when a picture's file changes, which says nothing about floats.
      const changed = tr.effects.some((e) => e.is(refreshGalleries)) && value.key !== keyOf(getSettings());
      if (tr.docChanged || changed || isLivePreview(tr.startState) !== isLivePreview(tr.state)) {
        return read(tr.state, getSettings(), tr, value.wraps);
      }
      if (!value.wraps.length) return value;
      let measured = false;
      for (const e of tr.effects) {
        if (!e.is(setRooms)) continue;
        measured = true;
        for (const [room, found] of e.value) Object.assign(room, found);
      }
      return measured || tr.selection ? { ...value, deco: draw(tr.state, value.wraps) } : value;
    },
    provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
  });
}

export type FloatWrapField = ReturnType<typeof floatWrapField>;

/**
 * Up and Down stop on a picture alone on its line, which has no height for the editor to stop at. Down from
 * there goes to the next line: the editor would start from the picture's foot, below the text beside it.
 */
export function floatWrapKeys(field: FloatWrapField): Extension {
  const alone = (state: EditorState) => (state.field(field, false)?.wraps ?? []).filter((w) => w.alone && w.room.floats);
  const nextLine = (view: EditorView, extend: boolean): boolean => {
    const { main, ranges } = view.state.selection;
    const w = ranges.length === 1 && alone(view.state).find((x) => main.head >= x.from && main.head <= x.to);
    if (!w || w.to >= view.state.doc.length) return false;
    const head = w.to + 1;
    view.dispatch({ selection: { anchor: extend ? main.anchor : head, head }, scrollIntoView: true, userEvent: "select" });
    return true;
  };
  return [
    EditorState.transactionFilter.of((tr) => stepOnto(tr, alone(tr.startState).map((w) => ({ startLine: w.line, endLine: w.line, from: w.from, to: w.to })))),
    Prec.highest(keymap.of([{ key: "ArrowDown", run: (view) => nextLine(view, false), shift: (view) => nextLine(view, true) }])),
  ];
}

/** Measures the space between where each wrap ends and the foot of its picture. */
export function floatWrapMeasure(field: FloatWrapField) {
  return ViewPlugin.fromClass(class {
    private sizes: ResizeObserver | null = null;
    private watched = new Set<HTMLElement>();
    private undoDrawFrom: () => void;
    private unfollow: () => void;

    constructor(private view: EditorView) {
      // A picture changes size when its image loads, or when its column does. As a float it has no height
      // of its own in the editor, so the editor does not notice.
      this.unfollow = followWindow(view.scrollDOM, (win) => {
        this.sizes = new win.ResizeObserver(() => this.schedule());
        this.schedule();
        return () => { this.sizes?.disconnect(); this.watched.clear(); };
      });
      // The editor leaves out lines above the part on screen, and a picture's line is above the text beside
      // it: without this, scrolling up drew that text at full width first and moved it when the picture came.
      this.undoDrawFrom = drawFrom(view, (from, state, topOf) => {
        const beside = (state.field(field, false)?.wraps ?? []).find((w) => w.from < from && state.doc.lineAt(from).number <= w.end);
        return beside && topOf(beside.from) + (beside.room.reach ?? UNKNOWN_REACH) > topOf(from) ? beside.from : from;
      });
    }

    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || u.geometryChanged || u.startState.field(field, false) !== u.state.field(field, false)) this.schedule();
    }

    schedule() {
      if (!this.watched.size && !this.wraps().length) return;
      this.view.requestMeasure({ key: this, read: () => this.measure(), write: (rooms) => this.keep(rooms) });
    }

    private wraps(): readonly Wrap[] { return this.view.state.field(field, false)?.wraps ?? []; }

    /** The pictures to float drawn on a wrap's line, whether they have room to or not, or null while the line is scrolled out of the page. */
    private picturesOf(w: Wrap): HTMLElement[] | null {
      const { view } = this;
      if (w.from < view.viewport.from || w.to > view.viewport.to) return null;
      const { node } = view.domAtPos(w.from);
      const line = (node.nodeType === 1 ? node as Element : node.parentElement)?.closest(".cm-line");
      return line ? Array.from(line.querySelectorAll<HTMLElement>("[data-patchwork-float]")) : null;
    }

    private measure(): Map<Room, Measured> {
      const rooms = new Map<Room, Measured>();
      const drawn = new Set<HTMLElement>();
      for (const w of this.wraps()) {
        const pictures = this.picturesOf(w);
        pictures?.forEach((el) => drawn.add(el));
        // None yet: Obsidian has just drawn the line, and float.ts comes by on the next frame.
        if (!pictures?.length || !w.room.dom?.isConnected) continue;
        const floating = pictures.filter((el) => el.hasClass("patchwork-float"));
        const top = w.room.dom.getBoundingClientRect().top;
        const foots = floating.map((el) => el.getBoundingClientRect().bottom + (parseFloat(getComputedStyle(el).marginBottom) || 0) * this.view.scaleY);
        const foot = Math.max(top, ...foots);
        w.room.reach = foots.length ? (Math.max(...foots) - this.view.documentTop) / this.view.scaleY - this.view.lineBlockAt(w.from).top : 0;
        // Rounded up: a fraction of a pixel short, and the line after it would still wrap.
        const height = Math.ceil((foot - top) / this.view.scaleY);
        const floats = floating.length > 0;
        if (Math.abs(height - w.room.height) >= 1 || floats !== w.room.floats) rooms.set(w.room, { height, floats });
      }
      for (const el of this.watched) if (!drawn.has(el)) { this.sizes?.unobserve(el); this.watched.delete(el); }
      for (const el of drawn) if (!this.watched.has(el)) { this.sizes?.observe(el); this.watched.add(el); }
      return rooms;
    }

    private keep(rooms: Map<Room, Measured>) {
      if (!rooms.size) return;
      // Straight after the editor's own pass, where changes are not allowed, and before the page is painted.
      queueMicrotask(() => { if (this.view.dom.isConnected) this.view.dispatch({ effects: setRooms.of(rooms) }); });
    }

    destroy() { this.undoDrawFrom(); this.unfollow(); }
  });
}
