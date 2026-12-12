import test from "node:test";
import assert from "node:assert/strict";
import { BoundedCache } from "../src/core/boundedCache.ts";

test("BoundedCache: keeps at most its limit, forgetting the least recently used (PAT-168)", () => {
  const c = new BoundedCache<string, number>(2);
  c.set("a", 1);
  c.set("b", 2);
  assert.equal(c.get("a"), 1); // a is now the most recent
  c.set("c", 3); // b goes
  assert.equal(c.size, 2);
  assert.equal(c.get("b"), undefined);
  assert.equal(c.get("a"), 1);
  assert.equal(c.get("c"), 3);
  c.set("c", 4); // replacing keeps the size
  assert.equal(c.size, 2);
  assert.equal(c.get("c"), 4);
  assert.equal(c.get("missing"), undefined);
});
