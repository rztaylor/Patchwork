// Which picture of the block each picture drawn in the editor dialog is now. The dialog names a picture by
// the number it was drawn with, and the note may change before the next drawing. No DOM, no Obsidian imports.

export interface DrawnPictures {
  /** The block was drawn afresh, with `count` pictures. */
  draw(count: number): void;
  /** The index now of the picture drawn as number `i`, or null if that cannot be told. */
  at(i: number): number | null;
  /**
   * Hold on to the picture drawn as number `i` for something that outlives this drawing, such as an open
   * file picker: the function returned gives its index now, through any number of drawings.
   */
  hold(i: number): () => number | null;
  /** The block changed, and its picture `i` is now picture `now[i]`, or null if that cannot be told. */
  follow(now: readonly (number | null)[]): void;
  /** The numbers drawn no longer stand for the block's pictures. Pictures held on to are kept. */
  outdate(): void;
  /** Another block is being edited: let go of everything. */
  forget(): void;
  /** Whether pictures were drawn and none of them can be told any more. */
  readonly lost: boolean;
}

export function drawnPictures(): DrawnPictures {
  let drawn: (number | null)[] = [];
  let held: { at: number | null }[] = [];
  const at = (i: number) => drawn[i] ?? null;
  const outdate = () => { drawn = drawn.map(() => null); };
  return {
    draw(count) { drawn = Array.from({ length: count }, (_, i) => i); },
    at,
    hold(i) {
      const picture = { at: at(i) };
      held.push(picture);
      return () => picture.at;
    },
    follow(now) {
      const to = (i: number | null) => (i === null ? null : now[i] ?? null);
      drawn = drawn.map(to);
      for (const picture of held) picture.at = to(picture.at);
    },
    outdate,
    forget() {
      outdate();
      for (const picture of held) picture.at = null;
      held = [];
    },
    get lost() { return drawn.length > 0 && drawn.every((i) => i === null); },
  };
}
