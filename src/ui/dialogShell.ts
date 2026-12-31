// The frame both dialogs are built in (the editor dialog in editPanel.ts and the Picture dialog in
// pictureDialog.ts), so they look, move focus and answer keys the same way (PAT-166): a dimmed overlay over
// the note's pane (or the window) with the dialog centred in it, a name for assistive technology, the
// title row with Undo, Redo and Close, the hidden file pickers, and the keys every dialog shares:
// - Tab and Shift+Tab stay inside the dialog, wrapping at its ends.
// - Escape is the dialog's (close, or step back); a field that uses Escape itself (the caption field puts
//   back its saved text) keeps it from the dialog.
// - Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z and Cmd/Ctrl+Y are the dialog's Undo and Redo, as its buttons, except in a
//   text field, which keeps its own typing history. Focus stays where it was in the dialog.
// When its note moves to another window, the dialog goes with it (PAT-245). When its note's tab closes or goes to
// Reading view, the dialog writes what is waiting first (PAT-261), and no tooltip of its buttons outlives them (PAT-262).
// It also holds the dialog's one waiting save (a focus point moved by the arrow keys or mid-drag, or a
// caption being typed), which Undo and Redo write first, so they undo that and not the
// change before it.
import { setIcon } from "obsidian";
import { pendingSave, type PendingSave } from "../core/pendingSave";
import { divIn, followWindow, hoverEnds, windowOf } from "../dom";
import { moveTab, tabStops } from "./focusTrap";
import { iconButton } from "./iconButton";

export interface ShellOptions {
  /** The note's element whose window the dialog is shown in: see PanelSource.page. */
  page: HTMLElement;
  /** The note element the overlay covers, or null for the whole window. */
  cover: HTMLElement | null;
  /** Classes added to the dialog element beside `patchwork-panel`. */
  cls?: string;
  /** Prefix of the hidden name element's id. */
  nameId: string;
  /** A click on the overlay outside the dialog. */
  onOutside(): void;
  /** Escape, unless a field kept it. */
  onEscape(): void;
  /** Undo or Redo, from the keys or the title row's buttons. */
  history(kind: "undo" | "redo"): void;
  /** Tab or Shift+Tab: the default moves through every control in the dialog. */
  onTab?(e: KeyboardEvent): void;
  /** Any other key the dialog handles itself. */
  onKey?(e: KeyboardEvent): void;
  /** The covered area changed size. */
  onResize?(): void;
  /** The dialog has come to another window, with what was waiting written: draw it again, for that window. */
  onMoved(): void;
}

/** A dialog's title row: see DialogShell.head. */
export interface HeadOptions {
  /** The type's icon, drawn into a span with `cls` (its colour). */
  icon?: { draw: (span: HTMLElement) => void; cls: string };
  title: string;
  /** A count or file name after the title; left out for none. */
  count?: string;
  /** Back, before the title, in a view inside the dialog. */
  back?: () => void;
  close: () => void;
}

/** What either dialog says when a change comes too late: its tab shows another note by then. */
export const NOTE_LEFT = "The note was closed before your last change was saved.";

/** What either dialog says to a change asked for while its images are being saved. */
export const SAVING = "Your images are still being saved. Try again in a moment.";

/** Marks a button that leaves the view or the dialog and changes nothing. */
export const LEAVE = "patchwork-leave";

let shellCount = 0;

/** Whether `el` is a field the user types text into, which keeps Escape and Undo for itself. */
const isTextField = (el: EventTarget | null): boolean =>
  typeof (el as Element | null)?.matches === "function" && (el as Element).matches("input[type=text], input[type=search], input:not([type]), textarea, [contenteditable=true]");

export class DialogShell {
  readonly overlay: HTMLElement;
  readonly el: HTMLElement;
  /** The window the dialog is shown in. */
  private win: typeof window;
  /**
   * What the dialog shows but has not written yet: a focus point, or a caption being typed. Undo and
   * Redo write it first. The dialog writes it before its other changes and before closing (or says that it
   * came too late, if its tab shows another note by then); Reset to centre drops it, since it replaces the move, and closing drops
   * what is left.
   */
  readonly pending: PendingSave = pendingSave({ set: (run, ms) => this.win.setTimeout(run, ms), clear: (id) => this.win.clearTimeout(id) });
  private nameEl: HTMLElement;
  private ro: ResizeObserver | null = null;
  private unfollow: (() => void) | null = null;
  private closed = false;

  constructor(private o: ShellOptions) {
    this.win = windowOf(o.page);
    this.overlay = divIn(o.page);
    this.overlay.addClass("patchwork-overlay");
    this.overlay.addEventListener("mousedown", (e) => { if (e.target === this.overlay) { e.preventDefault(); o.onOutside(); } });
    this.el = this.overlay.createDiv({ cls: `patchwork-panel${o.cls ? ` ${o.cls}` : ""}` });
    this.el.tabIndex = -1;
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-modal", "true");
    // Named through a hidden label, not aria-label: Obsidian shows a tooltip for every aria-label.
    this.nameEl = this.el.createSpan({ cls: "patchwork-sr-only" });
    this.nameEl.id = `${o.nameId}-${++shellCount}`;
    this.el.setAttribute("aria-labelledby", this.nameEl.id);
    this.el.addEventListener("keydown", this.onKey);
  }

  /** Put the dialog on screen, covering its area, in the window its note is in and in any it moves to. */
  show(observe: HTMLElement[] = []): void {
    this.unfollow = followWindow(this.o.page, (win) => {
      const moved = win !== this.win;
      // What is waiting is written before the dialog leaves its window, which may be closing and its timers with it.
      const focused = moved ? this.saveWaiting() : null;
      if (moved) hoverEnds(this.overlay);
      this.win = win;
      win.document.body.appendChild(this.overlay);
      this.place();
      this.ro = new win.ResizeObserver(() => { this.place(); this.o.onResize?.(); });
      this.ro.observe(this.o.cover ?? win.document.documentElement);
      for (const el of observe) this.ro.observe(el);
      if (moved) {
        (focused ?? this.el).focus({ preventScroll: true });
        this.o.onMoved();
      }
      return () => this.ro?.disconnect();
    });
  }

  /**
   * Write what is waiting, also the text typed in a field that saves it when it is left. Returns the control that
   * had the focus.
   */
  saveWaiting(): HTMLElement | null {
    this.pending.flush();
    const focused = this.el.ownerDocument.activeElement as HTMLElement | null;
    if (!focused || !this.el.contains(focused)) return null;
    focused.blur();
    return focused;
  }

  /** Whether focus is the dialog's to place: in it, or nowhere. The user may be typing in another pane. */
  hasFocus(): boolean {
    const { activeElement, body } = this.el.ownerDocument;
    return !activeElement || activeElement === body || this.el.contains(activeElement);
  }

  /**
   * Switch everything in the dialog that changes the note off while images are being saved, and on again after;
   * with `all`, also what only leaves the dialog.
   */
  setBusy(busy: boolean, all = false): void {
    this.el.setAttribute("aria-busy", String(busy));
    const controls = ".patchwork-panel-main, .patchwork-panel-head button, .patchwork-panel-footer :is(button, input, select)";
    this.el.querySelectorAll<HTMLElement>(controls).forEach((n) => { n.inert = busy && (all || !n.hasClass(LEAVE)); });
  }

  /** The dialog's name, as assistive technology announces it. */
  setName(text: string): void { this.nameEl.setText(text); }

  /**
   * The title row: the type's icon in its own colour, its name and a count or file name, then Undo,
   * Redo and Close (or Back first, in a view inside the dialog). Returns the row and its count element.
   */
  head(o: HeadOptions): { head: HTMLElement; count: HTMLElement | null } {
    const head = createDiv({ cls: "patchwork-panel-head" });
    if (o.back) iconButton(head, "arrow-left", "Back", o.back).addClass(LEAVE);
    const title = head.createDiv({ cls: "patchwork-panel-title" });
    if (o.icon) o.icon.draw(title.createSpan({ cls: `patchwork-panel-icon ${o.icon.cls}` }));
    title.createSpan({ text: o.title });
    const count = o.count === undefined ? null : title.createSpan({ cls: "patchwork-panel-count", text: o.count });
    iconButton(head, "undo-2", "Undo", () => this.history("undo"));
    iconButton(head, "redo-2", "Redo", () => this.history("redo"));
    iconButton(head, "x", "Close", o.close).addClass(LEAVE);
    return { head, count };
  }

  /** A hidden file picker for images, behind Add or Replace. */
  fileInput(multiple: boolean, onFiles: (files: File[]) => void): HTMLInputElement {
    const input = createEl("input", { type: "file", cls: "patchwork-hidden" });
    input.accept = "image/*";
    input.multiple = multiple;
    input.addEventListener("change", () => { const files = Array.from(input.files ?? []); input.value = ""; onFiles(files); });
    return input;
  }

  /**
   * Undo or Redo, keeping focus where it was in the dialog: Obsidian's undo focuses the note's editor,
   * and a redraw may replace the focused control (the dialog itself takes the focus then).
   */
  private history(kind: "undo" | "redo"): void {
    const doc = this.el.ownerDocument;
    const back = doc.activeElement as HTMLElement | null;
    this.pending.flush();
    this.o.history(kind);
    if (this.closed || this.el.contains(doc.activeElement)) return;
    if (back?.isConnected && this.el.contains(back)) back.focus({ preventScroll: true });
    else this.el.focus({ preventScroll: true });
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === "Tab" && !e.altKey && !e.metaKey && !e.ctrlKey) {
      if (this.o.onTab) this.o.onTab(e); else moveTab(e, tabStops(this.el));
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.o.onEscape(); return; }
    const key = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && !e.altKey && (key === "z" || key === "y")) {
      // Never reaches the note behind; a text field undoes its own typing.
      e.stopPropagation();
      if (isTextField(e.target)) return;
      e.preventDefault();
      this.history(key === "y" || e.shiftKey ? "redo" : "undo");
      return;
    }
    this.o.onKey?.(e);
  };

  /** Cover the note's pane, or the whole window. */
  private place(): void {
    const r = (this.o.cover ?? this.el.ownerDocument.documentElement).getBoundingClientRect();
    this.overlay.setCssProps({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.pending.cancel();
    this.unfollow?.();
    hoverEnds(this.overlay);
    this.overlay.remove();
  }
}

/** The Picture dialog's icon. */
export const pictureIcon = (span: HTMLElement): void => setIcon(span, "image");
