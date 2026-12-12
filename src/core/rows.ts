// Justified-row layout for the auto-gallery. Pure functions, no DOM.
//
// Rows fill the container width edge to edge. When a row would be taller than the height
// cap, it stays at the cap and is stretched to the width only as far as a slight crop
// (cover) allows: no picture loses more than MAX_ROW_CROP of its height. A row that still
// falls short (one or two pictures on a wide page) is narrower than the container and the
// page centres it (PAT-193).

/** The most of a picture's height a row at the height cap may crop to reach the edges. */
export const MAX_ROW_CROP = 0.1;

export interface RowOptions {
  /** Container width in px. */
  width: number;
  gap: number;
  targetHeight: number;
  maxPerRow: number;
  /** Cap on row height as a multiple of targetHeight (stops two portraits becoming huge). */
  maxHeightRatio?: number;
  /** Rows shorter than this multiple of targetHeight are penalised when choosing row breaks. */
  minHeightRatio?: number;
  /** Aspect ratio used when an image has no usable ratio yet (before load). */
  fallbackAspect?: number;
}

export interface Row {
  /** Indices into the input aspects array, in order. */
  indices: number[];
  height: number;
  /**
   * Width of each image in px. Widths plus gaps equal the container width, except in a row at the
   * height cap that could only reach it by cropping more than MAX_ROW_CROP: that row is narrower.
   */
  widths: number[];
  /** True when the height cap applied, so images may be cropped (slightly) to fit their cells. */
  cropped: boolean;
}

/** Height at which images with these aspect ratios exactly fill the width. */
export function fillHeight(aspects: number[], width: number, gap: number): number {
  const sum = aspects.reduce((a, b) => a + b, 0);
  if (sum <= 0) return 0;
  return (width - gap * (aspects.length - 1)) / sum;
}

/**
 * Choose row sizes (in order) that keep every row's natural height close to the target.
 * Rows shorter than minHeight pay an extra penalty, which is what makes narrow containers
 * prefer fewer images per row. Larger rows win ties, so equal images split 5 -> 3+2, 7 -> 4+3.
 */
export function partitionRows(
  aspects: number[], max: number, width: number, gap: number, target: number, minHeight = 0,
): number[] {
  const n = aspects.length;
  if (max <= 1) return new Array<number>(n).fill(1);
  const best = new Array<number>(n + 1).fill(Infinity);
  const choice = new Array<number>(n + 1).fill(0);
  best[n] = 0;
  for (let i = n - 1; i >= 0; i--) {
    for (let s = Math.min(max, n - i); s >= 1; s--) {
      const h = fillHeight(aspects.slice(i, i + s), width, gap);
      const dev = (h - target) / target;
      const short = Math.max(0, (minHeight - h) / target) * 3;
      const cost = dev * dev + short + best[i + s];
      if (cost < best[i] - 1e-9) { best[i] = cost; choice[i] = s; }
    }
  }
  const sizes: number[] = [];
  for (let i = 0; i < n; i += choice[i]) sizes.push(choice[i]);
  return sizes;
}

function build(aspects: number[], sizes: number[], o: Required<RowOptions>): Row[] {
  const maxH = o.maxHeightRatio * o.targetHeight;
  const rows: Row[] = [];
  let at = 0;
  for (const k of sizes) {
    const indices = Array.from({ length: k }, (_, j) => at + j);
    at += k;
    const a = indices.map((i) => aspects[i]);
    const hFull = fillHeight(a, o.width, o.gap);
    const cropped = hFull > maxH;
    const height = cropped ? maxH : hFull;
    // Widths stay proportional to the aspects. A row under the cap fills the width exactly. A capped
    // row is stretched past the pictures' own widths only up to the crop bound, so it may fall short.
    const sum = a.reduce((x, y) => x + y, 0);
    const avail = o.width - o.gap * (k - 1);
    const total = cropped ? Math.min(avail, (sum * height) / (1 - MAX_ROW_CROP)) : avail;
    rows.push({ indices, height, widths: a.map((x) => (x / sum) * total), cropped });
  }
  return rows;
}

/**
 * Lay out images (given by aspect ratio, width / height) as justified rows that each fill the
 * width (all but a capped row that would crop too much, see MAX_ROW_CROP). Narrow containers naturally end up with fewer images per row (down to one).
 */
export function layoutRows(aspectsIn: number[], opts: RowOptions): Row[] {
  const o: Required<RowOptions> = {
    maxHeightRatio: 1.6,
    minHeightRatio: 0.55,
    fallbackAspect: 1.5,
    ...opts,
  };
  const n = aspectsIn.length;
  if (n === 0 || !(o.width > 0)) return [];
  const aspects = aspectsIn.map((a) => (Number.isFinite(a) && a > 0 ? a : o.fallbackAspect));
  const max = Math.min(Math.max(1, Math.floor(o.maxPerRow)), n);
  const sizes = partitionRows(aspects, max, o.width, o.gap, o.targetHeight, o.minHeightRatio * o.targetHeight);
  return build(aspects, sizes, o);
}

/**
 * The gallery layout the page uses: justified rows aiming for the row height in effect (the plugin
 * setting, or the note's own). Rows fill the width, so their real heights vary with the pictures'
 * shapes; none is taller than 1.6 times the row height, and a row held there that would have to crop
 * a lot to fill the width is narrower instead.
 */
export function layoutGalleryRows(aspects: number[], o: { width: number; gap: number; maxPerRow: number; rowHeight: number }): Row[] {
  return layoutRows(aspects, { width: o.width, gap: o.gap, maxPerRow: o.maxPerRow, targetHeight: o.rowHeight });
}

/**
 * Which rows get a caption band under their pictures (captions underneath): a row where any picture has
 * a caption gives every picture in it the same band, so the row stays aligned; a row with none gets no
 * band. The band is added below the pictures, so it does not count toward the row's target height or
 * cap, and the pictures keep their size.
 */
export function captionBands(rows: Row[], hasCaption: (i: number) => boolean): boolean[] {
  return rows.map((r) => r.indices.some(hasCaption));
}
