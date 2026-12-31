// Live Preview: a gallery or collage with the cursor in it (PAT-142, PAT-284). It stays drawn, outlined, and its
// lines show only when asked for. Here are the rules both kinds share: showing the lines, and what the keys do.
// What is drawn, and how, is up to `gallery.ts` and `collage.ts`.
import { editorLivePreviewField } from "obsidian";
import { type EditorSelection, EditorState, type Extension, Prec, StateEffect, Transaction, type TransactionSpec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { type DrawnBlock, lineBelow, stepOntoBlock } from "../core/block";
import { isTyping, OWN_EDIT } from "../core/textChange";
import { requestEdit } from "../ui/editBridge";

/** On a drawn block with the cursor in it. */
export const SELECTED = "is-patchwork-selected";

/** On an editor whose cursor is in a drawn block: styles.css hides the text cursor, which would show below the block. */
const CURSOR_IN_BLOCK = "patchwork-cursor-in-block";

/** Obsidian's Live Preview switch for this editor; Source mode is the editor with it off. */
export const isLivePreview = (state: EditorState): boolean => state.field(editorLivePreviewField, false) ?? true;

/** Show the lines of the block at this position, until the cursor leaves it. */
export const revealLines = StateEffect.define<number>({ map: (pos, changes) => changes.mapPos(pos) });

/** The block's lines in the editor: put the cursor there and show them. */
export function showLines(view: EditorView, pos: number): void {
  view.dispatch({ selection: { anchor: pos }, effects: revealLines.of(pos), scrollIntoView: true });
  view.focus();
}

/** The drawn block holding the whole selection, if any. */
function selectedBlock(sel: EditorSelection, drawn: readonly DrawnBlock[]): DrawnBlock | undefined {
  if (sel.ranges.length !== 1) return undefined;
  return drawn.find((b) => sel.main.from >= b.from && sel.main.to <= b.to);
}

/**
 * Keeps the keyboard working with drawn blocks. Up and Down stop on a block instead of jumping over it, so it
 * is selected, and go past one that ends the note. Enter opens its editor. Typing or deleting in a selected
 * block shows its lines instead of changing text the user cannot see. A selection reaching beyond the block
 * edits as usual, and so do Patchwork's own edits, whose result shows in the drawn block (PAT-204).
 */
export function selectedBlockKeys(drawnIn: (state: EditorState) => readonly DrawnBlock[]): Extension {
  const selected = (state: EditorState) => selectedBlock(state.selection, drawnIn(state));
  const keepDrawn = (tr: Transaction): Transaction | TransactionSpec => {
    if (!tr.docChanged || !isTyping(tr.annotation(Transaction.userEvent))) return stepOnto(tr, drawnIn(tr.startState));
    const b = selected(tr.startState);
    return b ? { effects: revealLines.of(b.from), selection: tr.startState.selection, scrollIntoView: true } : tr;
  };
  const edit = (view: EditorView): boolean => {
    const b = selected(view.state);
    if (!b) return false;
    requestEdit({ view, pos: b.from });
    return true;
  };
  const down = (view: EditorView): boolean => {
    const b = selected(view.state);
    return !!b && writeBelow(view, b);
  };
  // Right goes through the block's text first, unseen: only from its end does it leave the block.
  const right = (view: EditorView): boolean => {
    const { main } = view.state.selection;
    const b = selected(view.state);
    return !!b && main.empty && main.head === b.to && writeBelow(view, b);
  };
  return [
    EditorState.transactionFilter.of(keepDrawn),
    EditorView.editorAttributes.of((view) => (selected(view.state) ? { class: CURSOR_IN_BLOCK } : null)),
    Prec.high(keymap.of([{ key: "Enter", run: edit }])),
    // Before Obsidian's own arrow keys, which stay on a block that ends the note.
    Prec.highest(keymap.of([{ key: "ArrowDown", run: down }, { key: "ArrowRight", run: right }])),
  ];
}

/** Up or Down over one of `blocks`, which the editor would jump past, stops on it instead. */
export function stepOnto(tr: Transaction, blocks: readonly DrawnBlock[]): Transaction | TransactionSpec {
  if (!blocks.length || tr.docChanged || !tr.selection || tr.annotation(Transaction.userEvent) !== "select") return tr;
  const before = tr.startState.selection;
  const after = tr.newSelection;
  if (before.ranges.length !== 1 || after.ranges.length !== 1 || !before.main.empty || !after.main.empty) return tr;
  const doc = tr.startState.doc;
  const to = stepOntoBlock(doc.lineAt(before.main.head).number - 1, doc.lineAt(after.main.head).number - 1, blocks);
  return to === null ? tr : { selection: { anchor: to }, scrollIntoView: true, userEvent: "select" };
}

/** Go past a block that ends the note, onto a new line to write on (PAT-283). False when the note goes on below it. */
function writeBelow(view: EditorView, block: DrawnBlock): boolean {
  const { doc, readOnly } = view.state;
  const insert = readOnly ? null : lineBelow(doc.sliceString(block.to));
  if (insert === null) return false;
  view.dispatch({
    changes: { from: doc.length, insert },
    selection: { anchor: doc.length + insert.length },
    scrollIntoView: true,
    userEvent: OWN_EDIT,
  });
  return true;
}
