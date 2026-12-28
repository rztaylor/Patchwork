import test from "node:test";
import assert from "node:assert/strict";
import { layoutLoop } from "../src/core/layoutLoop.ts";

/**
 * A page as the layout loop sees it: frames, an element with a width, and a size observer that, like
 * ResizeObserver, reports at the end of a frame and only a size that differs from its last report.
 */
function page() {
  const frames = new Map<number, () => void>();
  let nextFrame = 0;
  let reported = "0x0";
  const p = {
    width: 0,
    /** A gallery has a height of its own (its rows, or a placeholder) wherever it is drawn at all. */
    height: 0,
    reports: 0,
    layouts: [] as number[],
    rearms: 0,
    loop: undefined as unknown as ReturnType<typeof layoutLoop>,
    /** One frame: the frame callbacks, then `between` (the app changing the page), then the size report. */
    frame(between?: () => void) {
      const due = [...frames.values()];
      frames.clear();
      due.forEach((run) => run());
      between?.();
      const size = `${p.width}x${p.height}`;
      if (size !== reported) { reported = size; p.reports++; p.loop.sized(p.width); }
    },
    pending: () => frames.size,
  };
  p.loop = layoutLoop({
    requestFrame: (run) => { frames.set(++nextFrame, run); return nextFrame; },
    cancelFrame: (id) => { frames.delete(id); },
    measure: () => p.width,
    layout: (w) => { p.layouts.push(w); },
    rearm: () => { p.rearms++; reported = "0x0"; },
  });
  return p;
}

test("layoutLoop: lays out one frame after a size report, once for a burst of requests", () => {
  const p = page();
  p.width = 921.6;
  p.frame(); // the size is reported
  p.loop.schedule(); // a picture loads in the same frame
  p.loop.schedule();
  assert.equal(p.pending(), 1);
  assert.deepEqual(p.layouts, []);
  p.frame();
  assert.deepEqual(p.layouts, [921]);
  p.frame();
  assert.deepEqual(p.layouts, [921]); // nothing asked again
});

test("layoutLoop: a gallery out of the page at the frame it measures is laid out when it is back at the same width (PAT-198)", () => {
  const p = page();
  p.width = 921;
  p.frame(); // in the page: 921 is reported and a frame is asked for
  p.width = 0; // Reading view takes the section out...
  p.frame(() => { p.width = 921; }); // ...the frame measures 0, and it is back before sizes are checked
  assert.deepEqual(p.layouts, []);
  p.frame();
  assert.deepEqual(p.layouts, [921]);
});

test("layoutLoop: a gallery with no width asks for nothing until it has one", () => {
  const p = page();
  p.loop.schedule(); // mounted before it is in the page
  for (let i = 0; i < 5; i++) p.frame();
  assert.equal(p.rearms, 0);
  assert.equal(p.pending(), 0);
  p.width = 640;
  p.frame();
  p.frame();
  assert.deepEqual(p.layouts, [640]);
});

test("layoutLoop: a gallery in the page with a height but no width is not observed again every frame", () => {
  const p = page();
  p.height = 180; // in a pane squeezed to no width: reported, as its size is not 0 x 0
  for (let i = 0; i < 6; i++) p.frame();
  assert.equal(p.reports, 1);
  assert.equal(p.rearms, 0);
  assert.equal(p.pending(), 0);
  // The same after a miss: observing afresh reports the 0 width once, and it stops there.
  p.width = 500;
  p.frame();
  p.width = 0;
  for (let i = 0; i < 6; i++) p.frame();
  assert.equal(p.rearms, 1);
  assert.equal(p.reports, 3);
  assert.equal(p.pending(), 0);
  assert.deepEqual(p.layouts, []);
  p.width = 500;
  p.frame();
  p.frame();
  assert.deepEqual(p.layouts, [500]);
});

test("layoutLoop: a gallery hidden after its layout is laid out again when shown", () => {
  const p = page();
  p.width = 800;
  p.frame();
  p.frame();
  p.width = 0; // its tab goes to the background
  p.frame();
  p.frame();
  p.width = 800;
  p.frame();
  p.frame();
  assert.deepEqual(p.layouts, [800, 800]);
});

test("layoutLoop: nothing runs after dispose", () => {
  const p = page();
  p.width = 500;
  p.frame();
  assert.equal(p.pending(), 1);
  p.loop.dispose();
  assert.equal(p.pending(), 0);
  p.loop.schedule();
  assert.equal(p.pending(), 0);
  p.frame();
  assert.deepEqual(p.layouts, []);
  assert.equal(p.rearms, 0);
});

test("layoutLoop: leaving a window whose frame never comes, a layout is asked for afresh in the next (PAT-227)", () => {
  const p = page();
  p.width = 921;
  p.loop.schedule(); // a minimised window: the frame never runs
  p.loop.leave();
  assert.equal(p.pending(), 0); // nothing left behind in the window it left
  p.loop.schedule();
  assert.equal(p.pending(), 1);
  p.frame();
  assert.deepEqual(p.layouts, [921]);
});

test("layoutLoop: a width reported in the window it left does not count in the next (PAT-227)", () => {
  const p = page();
  p.loop.sized(921);
  p.loop.leave();
  p.loop.schedule(); // in the next window, before it has a width there
  p.frame();
  assert.equal(p.rearms, 0); // the new window's observer has reported nothing yet, and will
});
