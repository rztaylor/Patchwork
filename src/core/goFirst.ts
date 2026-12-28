// Take part in something another object does (a view of Obsidian's closing, say), just before it does it.

/**
 * From now on, run `first` with the same arguments before each call of `on[name]`, whose result is passed on.
 * Returns what puts it back. If someone else has put their own in front since, it stays in place under theirs.
 */
export function goFirst<K extends string, F extends (...args: never[]) => unknown>(on: Record<K, F>, name: K, first: (...args: Parameters<F>) => void): () => void {
  const own = Object.prototype.hasOwnProperty.call(on, name);
  const was = on[name];
  const both = function (this: unknown, ...args: Parameters<F>): unknown {
    first(...args);
    return was.apply(this, args);
  } as unknown as F;
  on[name] = both;
  return () => {
    if (on[name] !== both) return;
    if (own) on[name] = was;
    else delete (on as Partial<typeof on>)[name];
  };
}
