// Focal-point maths. `pw:focus=x,y` names the point of an image (percent of its width and height)
// that should stay in view when a cell crops the image. CSS `object-position` instead aligns a
// percentage of the image with the same percentage of the box, so for each cell we convert the
// focal point into the object-position that centres it as far as the crop allows. Only the image
// and cell shapes (width / height) are needed. Also the arrow-key steps of a focus point and how it is read out,
// the same in both dialogs, and the shared `clamp` and `Point`. Pure; no DOM.

export interface Point { x: number; y: number }

/** `n` kept between `lo` and `hi`. */
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * The fraction of the image that stays visible along each axis when it covers the cell
 * (object-fit: cover). Along the axis that overflows it is below 1; along the other it is 1.
 */
export function visibleFraction(imageAspect: number, cellAspect: number): Point {
  if (!(imageAspect > 0) || !(cellAspect > 0)) return { x: 1, y: 1 };
  if (imageAspect > cellAspect) return { x: cellAspect / imageAspect, y: 1 };
  if (imageAspect < cellAspect) return { x: 1, y: imageAspect / cellAspect };
  return { x: 1, y: 1 };
}

const axisToPosition = (focus: number, visible: number): number => {
  if (visible >= 1) return 50;
  const left = clamp(focus / 100 - visible / 2, 0, 1 - visible);
  return (left / (1 - visible)) * 100;
};

const axisToFocus = (position: number, visible: number): number =>
  visible >= 1 ? 50 : (clamp(position, 0, 100) / 100 * (1 - visible) + visible / 2) * 100;

/** The `object-position` (percent) that keeps `focus` as centred as possible in this cell. */
export function focusToPosition(focus: Point, imageAspect: number, cellAspect: number): Point {
  const v = visibleFraction(imageAspect, cellAspect);
  return { x: axisToPosition(focus.x, v.x), y: axisToPosition(focus.y, v.y) };
}

/** The focal point at the centre of the visible window for a given `object-position`. */
export function positionToFocus(position: Point, imageAspect: number, cellAspect: number): Point {
  const v = visibleFraction(imageAspect, cellAspect);
  return { x: axisToFocus(position.x, v.x), y: axisToFocus(position.y, v.y) };
}

/**
 * New `object-position` (percent) along one axis after dragging the image by `deltaPx`. Dragging the
 * picture right shows more of its left side, so the position decreases. `overflowPx` is how many
 * pixels the image extends beyond the frame along that axis; with none the position cannot change.
 */
export function dragPosition(startPosition: number, deltaPx: number, overflowPx: number): number {
  if (!(overflowPx > 0)) return startPosition;
  return clamp(startPosition - (deltaPx / overflowPx) * 100, 0, 100);
}

/** Format a focal point for `pw:focus=x,y`: whole percentages. */
export function formatFocus(f: Point): string {
  return `${Math.round(clamp(f.x, 0, 100))},${Math.round(clamp(f.y, 0, 100))}`;
}

/**
 * How far, in px, a picture covering a frame (object-fit: cover) reaches past it along each axis. Only
 * the axis where the picture is longer than the frame overflows; nothing is known until both are sized.
 */
export function overflowPx(imageAspect: number, cellAspect: number, frameWidth: number, frameHeight: number): Point {
  if (!(imageAspect > 0) || !(frameWidth > 0) || !(frameHeight > 0)) return { x: 0, y: 0 };
  if (imageAspect > cellAspect) return { x: frameHeight * imageAspect - frameWidth, y: 0 };
  return { x: 0, y: frameWidth / imageAspect - frameHeight };
}

/** How far an arrow key moves the focus point, in percent of the picture, and how far with Shift. */
export const FOCUS_STEP = 1;
export const FOCUS_STEP_SHIFT = 10;

const ARROWS = new Map<string, Point>([
  ["ArrowLeft", { x: -1, y: 0 }], ["ArrowRight", { x: 1, y: 0 }], ["ArrowUp", { x: 0, y: -1 }], ["ArrowDown", { x: 0, y: 1 }],
]);

const stepFocus = (focus: Point, dir: Point, shift: boolean): Point => {
  const step = shift ? FOCUS_STEP_SHIFT : FOCUS_STEP;
  const whole = (n: number) => clamp(Math.round(n), 0, 100);
  return { x: whole(focus.x + dir.x * step), y: whole(focus.y + dir.y * step) };
};

/**
 * The focus point after an arrow key (`key` as the key event names it): one step along that axis, kept on
 * the picture and on whole percentages, which is what `pw:focus` stores. Null for any other key.
 */
export function nudgeFocus(focus: Point, key: string, shift: boolean): Point | null {
  const dir = ARROWS.get(key);
  return dir ? stepFocus(focus, dir, shift) : null;
}

/**
 * The `object-position` after an arrow key in a frame of `cellAspect`: the focus point at its centre
 * moves as `nudgeFocus` says, as far as the crop allows. Only the key's own axis changes, so the other
 * stays exactly where a drag left it. Null for any other key.
 */
export function nudgePosition(position: Point, key: string, shift: boolean, imageAspect: number, cellAspect: number): Point | null {
  const dir = ARROWS.get(key);
  if (!dir) return null;
  const next = focusToPosition(stepFocus(positionToFocus(position, imageAspect, cellAspect), dir, shift), imageAspect, cellAspect);
  return dir.x ? { x: next.x, y: position.y } : { x: position.x, y: next.y };
}

/** Where a focus point is, in words: "40% across, 60% down". */
export const focusWhere = (f: Point): string => `${Math.round(f.x)}% across, ${Math.round(f.y)}% down`;

/** The line both dialogs show for a focus point. */
export const focusReadout = (f: Point): string => `Focus point: ${focusWhere(f)}`;

/**
 * What to write as a picture's `pw:focus` after the Position view: `undefined` when nothing changed
 * (no edit, no undo step), `null` to remove it (the centre, 50,50, is the default), else the value.
 */
export function focusToWrite(next: Point, current: Point | undefined): string | null | undefined {
  const value = formatFocus(next);
  if (value === (current ? formatFocus(current) : "50,50")) return undefined;
  return value === "50,50" ? null : value;
}
