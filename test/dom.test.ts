// The window helpers of dom.ts, on stand-ins for windows and elements: the rest of dom.ts needs a page.
import test from "node:test";
import assert from "node:assert/strict";
import { followWindow, hoverEnds, nextFrame, pointerLeft, watchChildren, whenFound, windowOf } from "../src/dom.ts";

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

/** A window whose frames are drawn by hand, each only once; and what `whenFound` said it found. */
function looking<T>(find: () => T | null, ms: number) {
  const win = fakeWindow("main");
  const said: (T | null)[] = [];
  const stop = whenFound(fakeElement(win).el, find, ms, (found) => { said.push(found); });
  const draw = () => { const runs = [...win.frames.values()]; win.frames.clear(); runs.forEach((run) => run()); };
  return { win, said, stop, draw };
}

test("whenFound: looks again on each frame until it is drawn, then no more", () => {
  let drawn: string | null = null;
  const { win, said, draw } = looking(() => drawn, 60_000);
  draw(); draw(); draw();
  assert.deepEqual(said, []);
  drawn = "collage";
  draw();
  assert.deepEqual(said, ["collage"]);
  assert.equal(win.frames.size, 0);
});

test("whenFound: gives up when the time is over, with none after one look", () => {
  const { win, said, draw } = looking(() => null, 0);
  assert.deepEqual(said, []);
  draw();
  assert.deepEqual(said, [null]);
  assert.equal(win.frames.size, 0);
});

test("whenFound: stopped while it looks, it says nothing", () => {
  const { win, said, stop, draw } = looking(() => null, 60_000);
  draw();
  stop();
  assert.equal(win.frames.size, 0);
  draw();
  assert.deepEqual(said, []);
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

test("pointerLeft: says the mouse left, with an event of the window the element is in", () => {
  const main = fakeWindow("main"), popout = fakeWindow("popout");
  const { el, moveTo } = fakeElement(main);
  const sent: { from: string; type: string; init: PointerEventInit }[] = [];
  for (const win of [main, popout]) {
    Object.assign(win, { PointerEvent: class { constructor(type: string, init: PointerEventInit) { Object.assign(this, { from: win.name, type, init }); } } });
  }
  el.dispatchEvent = (e) => { sent.push(e as unknown as typeof sent[number]); return true; };
  moveTo(popout);
  pointerLeft(el);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].from, "popout");
  assert.equal(sent[0].type, "pointerout");
  // It must reach Obsidian's listener on the body, which passes over touch and a move to inside the element.
  assert.deepEqual(sent[0].init, { bubbles: true, pointerType: "mouse", isPrimary: true });
});

test("hoverEnds: the innermost labelled control under the mouse hears that it left, and nothing does without one", () => {
  const win = Object.assign(fakeWindow("main"), { PointerEvent: class { type: string; constructor(type: string) { this.type = type; } } });
  const heard: string[] = [];
  const control = (name: string) => {
    const { el } = fakeElement(win);
    el.dispatchEvent = (e) => { heard.push(`${name} ${e.type}`); return true; };
    return el;
  };
  let under: Element[] = [control("toolbar"), control("button")];
  // A bare :hover finds only links in a popout, so the search must name the label.
  const root = { querySelectorAll: (sel: string) => sel === "[aria-label]:hover" ? under : [] } as unknown as Element;
  hoverEnds(root);
  assert.deepEqual(heard, ["button pointerout"]);
  under = [];
  hoverEnds(root);
  assert.equal(heard.length, 1);
});
