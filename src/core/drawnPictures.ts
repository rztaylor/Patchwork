// Which picture of the block each picture drawn in the editor dialog is now. The dialog names a picture by
// the number it was drawn with, and the note may change before the next drawing. No DOM, no Obsidian imports.

export interface DrawnPictures {
  /** The block was drawn afresh, with `count` pictures. */
  draw(count: number): void;
  /** The index now of the picture drawn as number `i`, or null if that cannot be told. */
  at(i: number): number | null;
  /**
   * Hold on to the block's picture `at` for something that outlives this drawing, such as an open file
   * picker or a file being saved: the function returned gives its index now, through any number of drawings.
   */
  hold(at: number | null): () => number | null;
  /** The block changed, and its picture `i` is now picture `now[i]`, or null if that cannot be told. */
  follow(now: readonly (number | null)[]): void;
  /** The numbers drawn no longer stand for the block's pictures. Pictures held on to are kept. */
  outdate(): void;
  /** Whether pictures were drawn and none of them can be told any more. */
  readonly lost: boolean;
}

export function drawnPictures(): DrawnPictures {
  let drawn: (number | null)[] = [];
  const held: { at: number | null }[] = [];
  return {
    draw(count) { drawn = Array.from({ length: count }, (_, i) => i); },
    at: (i) => drawn[i] ?? null,
    hold(at) {
      const picture = { at };
      held.push(picture);
      return () => picture.at;
    },
    follow(now) {
      const to = (i: number | null) => (i === null ? null : now[i] ?? null);
      drawn = drawn.map(to);
      for (const picture of held) picture.at = to(picture.at);
    },
    outdate() { drawn = drawn.map(() => null); },
    get lost() { return drawn.length > 0 && drawn.every((i) => i === null); },
  };
}
