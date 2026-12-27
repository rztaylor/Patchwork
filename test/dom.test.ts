// The window helpers of dom.ts, on stand-ins for windows and elements: the rest of dom.ts needs a page.
import test from "node:test";
import assert from "node:assert/strict";
import { followWindow, nextFrame, watchChildren, windowOf } from "../src/dom.ts";

/** A window that notes its frames and mutation observers, and an element that can be moved to another one. */
function fakeWindow(name: string) {
  const frames = new Map<number, () => void>();
  const watched = new Set<() => void>();
  return {
    name, frames, watched,
    requestAnimationFrame: (run: () => void) => { frames.set(frames.size + 1, run); return frames.size; },
    cancelAnimationFrame: (id: number) => { frames.delete(id); },
    MutationObserver: class {
      run: () => void;
      constructor(run: () => void) { this.run = run; }
      observe() { watched.add(this.run); }
      disconnect() { watched.delete(this.run); }
    },
  };
}
type FakeWindow = ReturnType<typeof fakeWindow>;

function fakeElement(win: FakeWindow) {
  const migrated = new Set<() => void>();
  // As Obsidian does it: one count for all listeners of an element, which hear of nothing once it is down to none.
  let count = 0;
  const el = {
    ownerDocument: { defaultView: win },
    onWindowMigrated: (run: () => void) => { count++; migrated.add(run); return () => { count--; migrated.delete(run); }; },
  };
  return {
    el: el as unknown as HTMLElement,
    moveTo(next: FakeWindow) { el.ownerDocument = { defaultView: next }; if (count > 0) migrated.forEach((run) => run()); },
  };
}
const nameOf = (win: unknown) => (win as FakeWindow).name;

test("windowOf: the window an element is in now, and a document's own", () => {
  const main = fakeWindow("main"), popout = fakeWindow("popout");
  const { el, moveTo } = fakeElement(main);
  assert.equal(nameOf(windowOf(el)), "main");
  moveTo(popout);
  assert.equal(nameOf(windowOf(el)), "popout");
  assert.equal(nameOf(windowOf({ ownerDocument: null, defaultView: popout } as unknown as Document)), "popout");
});

test("nextFrame: is cancelled in the window it was asked of, wherever the element is by then", () => {
  const main = fakeWindow("main"), popout = fakeWindow("popout");
  const { el, moveTo } = fakeElement(main);
  const cancel = nextFrame(el, () => {});
  popout.requestAnimationFrame(() => {}); // another's frame there, with the same number
  moveTo(popout);
  cancel();
  assert.equal(main.frames.size, 0);
  assert.equal(popout.frames.size, 1);
});

test("followWindow: stops in the window left before it starts in the next, until it is stopped", () => {
  const main = fakeWindow("main"), popout = fakeWindow("popout");
  const { el, moveTo } = fakeElement(main);
  const log: string[] = [];
  const stop = followWindow(el, (win) => { log.push(`start ${nameOf(win)}`); return () => { log.push(`stop ${nameOf(win)}`); }; });
  moveTo(popout);
  assert.deepEqual(log, ["start main", "stop main", "start popout"]);
  stop();
  moveTo(main);
  assert.deepEqual(log, ["start main", "stop main", "start popout", "stop popout"]);
});

test("followWindow: stopping twice stops once, and leaves the element's other listeners alone", () => {
  const main = fakeWindow("main"), popout = fakeWindow("popout");
  const { el, moveTo } = fakeElement(main);
  let stops = 0;
  const heard: string[] = [];
  const stop = followWindow(el, () => () => { stops++; });
  el.onWindowMigrated(() => { heard.push("other"); });
  stop();
  stop();
  assert.equal(stops, 1);
  moveTo(popout);
  assert.deepEqual(heard, ["other"]);
});

test("watchChildren: watches from one window at a time", () => {
  const main = fakeWindow("main"), popout = fakeWindow("popout");
  const { el, moveTo } = fakeElement(main);
  const stop = watchChildren(el, false, () => {});
  assert.deepEqual([main.watched.size, popout.watched.size], [1, 0]);
  moveTo(popout);
  assert.deepEqual([main.watched.size, popout.watched.size], [0, 1]);
  stop();
  assert.equal(popout.watched.size, 0);
});
