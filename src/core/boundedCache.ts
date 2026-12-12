// A map that forgets its least recently used entries past a size limit, for caches that would otherwise
// grow for as long as Obsidian stays open (picture shapes, laid-out heights). Pure.

export class BoundedCache<K, V> {
  private map = new Map<K, V>();
  private readonly limit: number;

  constructor(limit: number) { this.limit = limit; }

  get size(): number { return this.map.size; }

  /** The value for `key`, which then counts as just used. */
  get(key: K): V | undefined {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key) as V;
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  /** Keep `value` for `key`, forgetting the least recently used entry if that goes past the limit. */
  set(key: K, value: V): void {
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.limit) this.map.delete(this.map.keys().next().value as K);
  }
}
