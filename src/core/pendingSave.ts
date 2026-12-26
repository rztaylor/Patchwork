// A save that waits: the focus point moved by the arrow keys is written a moment after the last key
// press, so a run of presses is one undo step; a drag, or a caption being typed, when it ends. Whoever is
// about to do something that must come after the save (Undo, Redo, another change, closing) flushes it first.
// Pure: the clock is handed in.

export interface SaveClock {
  /** Run `run` after `ms` milliseconds; returns what `clear` takes to call it off. */
  set(run: () => void, ms: number): number;
  clear(id: number): void;
}

/** How long after the last arrow key the focus point is saved, in both dialogs. */
export const SAVE_DELAY_MS = 400;

export interface PendingSave {
  /** Whether a save is waiting to be written. */
  readonly pending: boolean;
  /** Write with `write` once the delay passes with no other call; it replaces a save already waiting. */
  set(write: () => void): void;
  /** Keep `write` until `flush`, however long that takes; it replaces a save already waiting. */
  hold(write: () => void): void;
  /** Write the waiting save now, if there is one. */
  flush(): void;
  /** Drop the waiting save unwritten. */
  cancel(): void;
}

export function pendingSave(clock: SaveClock, delayMs = SAVE_DELAY_MS): PendingSave {
  let waiting: (() => void) | null = null;
  let timer: number | null = null;
  const cancel = () => {
    if (timer !== null) clock.clear(timer);
    timer = null;
    waiting = null;
  };
  const hold = (write: () => void) => {
    cancel();
    waiting = write;
  };
  // Cleared before it is written, so a write that sets or flushes again starts afresh.
  const flush = () => {
    const write = waiting;
    cancel();
    write?.();
  };
  return {
    get pending() { return waiting !== null; },
    set(write) {
      hold(write);
      timer = clock.set(() => { timer = null; flush(); }, delayMs);
    },
    hold, flush, cancel,
  };
}
