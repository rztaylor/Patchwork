// When a gallery lays itself out. A size report or a loaded picture asks for a layout; the layout
// happens one frame later, at the width measured then, so a burst of requests costs one layout.
// Pure: the frame, the measuring and the size observer are handed in.

export interface LayoutLoopHost {
  requestFrame: (run: () => void) => number;
  cancelFrame: (id: number) => void;
  /** The element's width now: 0 while it is hidden or out of the document. */
  measure: () => number;
  layout: (width: number) => void;
  /**
   * Start observing the element's size afresh, so that the observer reports it again once it has one
   * even if that is the size it last reported.
   */
  rearm: () => void;
}

export interface LayoutLoop {
  /** Ask for a layout on the next frame. */
  schedule: () => void;
  /** The size observer reported this width: ask for a layout on the next frame. */
  sized: (width: number) => void;
  /**
   * The element left the window whose frames and size observer it used: forget the layout asked for there,
   * which may never come (a minimised window draws no frames), and what was reported there.
   */
  leave: () => void;
  dispose: () => void;
}

export function layoutLoop(host: LayoutLoopHost): LayoutLoop {
  let frame = 0;
  let disposed = false;
  /** The width the observer last reported, 0 before any report and after observing afresh. */
  let reported = 0;
  const run = () => {
    frame = 0;
    if (disposed) return;
    const width = Math.floor(host.measure());
    if (width > 0) host.layout(width);
    // Told it has a width, but measured at a moment it had none: Reading view can take a section out
    // of the page for a frame and put it back at the width it had, which no size report follows
    // (PAT-198). Observing afresh brings one once it has a width again. Only after a report of a
    // width: an element that is in the page with a height but no width is reported afresh each time,
    // and would otherwise be observed again every frame.
    else if (reported > 0) { reported = 0; host.rearm(); }
  };
  const leave = () => { if (frame) host.cancelFrame(frame); frame = 0; reported = 0; };
  const schedule = () => { if (!frame && !disposed) frame = host.requestFrame(run); };
  return {
    schedule,
    sized: (width) => { reported = width; schedule(); },
    leave,
    dispose: () => { disposed = true; leave(); },
  };
}
