// What the editor dialog is doing: which view it shows and of which picture, whether it is busy, and
// whether it must be redrawn. One value, changed only by dialogStep. No DOM, no Obsidian imports.
import { keepIndex, tapSlot } from "./arrange.ts";

/** Pictures are named by where they are in the block now, not by the number they were drawn with. */
export type DialogView =
  /** The whole block, with one picture selected or none. */
  | { name: "main"; picture: number | null }
  /** One picture's Position view. */
  | { name: "position"; picture: number };

export interface DialogState {
  readonly view: DialogView;
  /** `asking`: whether to throw a draft away. `saving`: images are being saved, and nothing else may change the block. */
  readonly phase: "open" | "asking" | "saving" | "closed";
  /** A redraw that is due: one that `may-wait` while the dialog is in use, or `now`, as what is drawn no longer stands for the block. */
  readonly redraw: "none" | "may-wait" | "now";
}

export type DialogEvent =
  /** A picture clicked, or chosen with the keyboard: selects it, or lets go of it if it was selected. */
  | { type: "tap"; picture: number }
  /** Open a picture's Position view. */
  | { type: "position"; picture: number }
  /** Back to the main view with nothing selected. */
  | { type: "main" }
  /** The dialog rewrote the block and `picture` is selected after it; a Position view with none given stays as it is. */
  | { type: "rewrote"; picture: number | null }
  /** The block changed some other way (Undo, Redo, the note itself): where the picture shown is now, or null if that cannot be told. */
  | { type: "followed"; picture: number | null }
  | { type: "redraw"; when: "may-wait" | "now" }
  /** The block was drawn, with `count` pictures. */
  | { type: "drawn"; count: number }
  | { type: "ask" } | { type: "keep" }
  | { type: "save" } | { type: "saved" }
  | { type: "close" };

export const openDialog = (picture: number | null): DialogState => ({ view: { name: "main", picture }, phase: "open", redraw: "none" });

const main = (picture: number | null): DialogView => ({ name: "main", picture });

/** `view` with its picture now at `picture`; without one there is nothing to position. */
const at = (view: DialogView, picture: number | null): DialogView => (picture === null ? main(null) : { ...view, picture });

/** The dialog's state after an event. An event that is not allowed in `s` leaves it as it is. */
export function dialogStep(s: DialogState, e: DialogEvent): DialogState {
  if (s.phase === "closed") return s;
  const open = s.phase === "open";
  switch (e.type) {
    case "tap": return open ? { ...s, view: main(tapSlot(s.view.picture, e.picture)) } : s;
    case "position": return open ? { ...s, view: { name: "position", picture: e.picture } } : s;
    case "main": return { ...s, view: main(null) };
    case "rewrote": return s.phase === "saving" ? s : { ...s, view: s.view.name === "position" ? at(s.view, e.picture ?? s.view.picture) : main(e.picture) };
    case "followed": {
      const lost = s.view.picture !== null && e.picture === null;
      return { ...s, view: at(s.view, e.picture), redraw: lost ? "now" : s.redraw };
    }
    case "redraw": return s.redraw === "now" ? s : { ...s, redraw: e.when };
    case "drawn": return { ...s, view: at(s.view, keepIndex(s.view.picture, e.count)), redraw: "none" };
    case "ask": return open ? { ...s, phase: "asking" } : s;
    case "keep": return s.phase === "asking" ? { ...s, phase: "open" } : s;
    case "save": return open ? { ...s, phase: "saving" } : s;
    case "saved": return s.phase === "saving" ? { ...s, phase: "open" } : s;
    case "close": return { ...s, phase: "closed" };
  }
}
