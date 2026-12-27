import test from "node:test";
import assert from "node:assert/strict";
import { pendingSave, SAVE_DELAY_MS } from "../src/core/pendingSave.ts";

/** A clock whose timers run only when the test moves it on. */
function clock() {
  const timers = new Map<number, { at: number; run: () => void }>();
  let now = 0;
  let next = 0;
  return {
    set: (run: () => void, ms: number) => { timers.set(++next, { at: now + ms, run }); return next; },
    clear: (id: number) => { timers.delete(id); },
    waiting: () => timers.size,
    advance(ms: number) {
      now += ms;
      for (const [id, t] of [...timers]) if (t.at <= now && timers.delete(id)) t.run();
    },
  };
}

function setup() {
  const c = clock();
  const writes: string[] = [];
  return { c, writes, save: pendingSave(c), write: (what: string) => () => { writes.push(what); } };
}

test("a save that was set is written once the delay has passed, and not before", () => {
  const { c, writes, save, write } = setup();
  assert.equal(save.pending, false);
  save.set(write("a"));
  assert.equal(save.pending, true);
  c.advance(SAVE_DELAY_MS - 1);
  assert.deepEqual(writes, []);
  assert.equal(save.pending, true);
  c.advance(1);
  assert.deepEqual(writes, ["a"]);
  assert.equal(save.pending, false);
  c.advance(10 * SAVE_DELAY_MS);
  assert.deepEqual(writes, ["a"]);
});

test("the delay is the one both dialogs share unless another is given", () => {
  assert.equal(SAVE_DELAY_MS, 400);
  const c = clock();
  const writes: string[] = [];
  const save = pendingSave(c, 50);
  save.set(() => { writes.push("a"); });
  c.advance(49);
  assert.deepEqual(writes, []);
  c.advance(1);
  assert.deepEqual(writes, ["a"]);
});

test("setting again starts the delay again and keeps only the last save: a run of key presses is one write", () => {
  const { c, writes, save, write } = setup();
  save.set(write("a"));
  c.advance(SAVE_DELAY_MS - 1);
  save.set(write("b"));
  assert.equal(c.waiting(), 1);
  c.advance(SAVE_DELAY_MS - 1);
  assert.deepEqual(writes, []);
  c.advance(1);
  assert.deepEqual(writes, ["b"]);
});

test("flush writes a waiting save at once, and only once", () => {
  const { c, writes, save, write } = setup();
  save.set(write("a"));
  save.flush();
  assert.deepEqual(writes, ["a"]);
  assert.equal(save.pending, false);
  assert.equal(c.waiting(), 0);
  save.flush();
  c.advance(10 * SAVE_DELAY_MS);
  assert.deepEqual(writes, ["a"]);
});

test("flush with nothing waiting writes nothing", () => {
  const { writes, save } = setup();
  save.flush();
  assert.deepEqual(writes, []);
  assert.equal(save.pending, false);
});

test("cancel drops a waiting save", () => {
  const { c, writes, save, write } = setup();
  save.set(write("a"));
  save.cancel();
  assert.equal(save.pending, false);
  assert.equal(c.waiting(), 0);
  save.flush();
  c.advance(10 * SAVE_DELAY_MS);
  assert.deepEqual(writes, []);
});

test("a held save waits for flush however long that takes: a drag is written when it ends", () => {
  const { c, writes, save, write } = setup();
  save.hold(write("drag"));
  assert.equal(save.pending, true);
  assert.equal(c.waiting(), 0);
  c.advance(10 * SAVE_DELAY_MS);
  assert.deepEqual(writes, []);
  assert.equal(save.pending, true);
  save.flush();
  assert.deepEqual(writes, ["drag"]);
  assert.equal(save.pending, false);
});

test("holding takes over from a save that was counting down, and setting from one that was held", () => {
  const a = setup();
  a.save.set(a.write("keys"));
  a.save.hold(a.write("drag"));
  assert.equal(a.c.waiting(), 0);
  a.c.advance(10 * SAVE_DELAY_MS);
  assert.deepEqual(a.writes, []);
  a.save.flush();
  assert.deepEqual(a.writes, ["drag"]);

  const b = setup();
  b.save.hold(b.write("drag"));
  b.save.set(b.write("keys"));
  b.c.advance(SAVE_DELAY_MS);
  assert.deepEqual(b.writes, ["keys"]);
});

test("a held save can be cancelled", () => {
  const { writes, save, write } = setup();
  save.hold(write("drag"));
  save.cancel();
  assert.equal(save.pending, false);
  save.flush();
  assert.deepEqual(writes, []);
});

test("a write that sets or flushes the save again is not run twice", () => {
  const { c, writes, save, write } = setup();
  save.set(() => { writes.push("a"); assert.equal(save.pending, false); save.flush(); });
  save.flush();
  assert.deepEqual(writes, ["a"]);
  save.set(() => { writes.push("b"); save.set(write("c")); });
  c.advance(SAVE_DELAY_MS);
  assert.deepEqual(writes, ["a", "b"]);
  assert.equal(save.pending, true);
  c.advance(SAVE_DELAY_MS);
  assert.deepEqual(writes, ["a", "b", "c"]);
});

test("a clock may number its first timer 0", () => {
  const cleared: number[] = [];
  let run: (() => void) | null = null;
  const save = pendingSave({ set: (fn) => { run = fn; return 0; }, clear: (id) => { cleared.push(id); run = null; } });
  const writes: string[] = [];
  save.set(() => { writes.push("a"); });
  save.cancel();
  assert.deepEqual(cleared, [0]);
  assert.equal(run, null);
});
