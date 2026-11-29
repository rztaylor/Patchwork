// Justified-row layout for the auto-gallery. Pure functions, no DOM.

export interface RowOptions {
  /** Container width in px. */
  width: number;
  gap: number;
  targetHeight: number;
  maxPerRow: number;
  /** Cap on row height as a multiple of targetHeight (stops two portraits becoming huge). */
  maxHeightRatio?: number;
  /** Rows shorter than this multiple of targetHeight trigger fewer images per row. */
  minHeightRatio?: number;
  /** Last row: stretch to fill the width, or stay left-aligned at the target height. */
  finalRow: "stretch" | "start";
  /** Aspect ratio used when an image has no usable ratio yet (before load). */
  fallbackAspect?: number;
}

export interface Row {
  /** Indices into the input aspects array, in order. */
  indices: number[];
  height: number;
  /** Width of each image in px (aspect * height). */
  widths: number[];
  align: "stretch" | "start" | "center";
}

/** Balanced split of n images into rows of at most maxPerRow, larger rows first (5 -> 3+2). */
export function splitCounts(n: number, maxPerRow: number): number[] {
  if (n <= 0) return [];
  const max = Math.max(1, Math.floor(maxPerRow));
  const rows = Math.ceil(n / max);
  const base = Math.floor(n / rows);
  const extra = n % rows;
  return Array.from({ length: rows }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Height at which images with these aspect ratios exactly fill the width. */
export function fillHeight(aspects: number[], width: number, gap: number): number {
  const sum = aspects.reduce((a, b) => a + b, 0);
  if (sum <= 0) return 0;
  return (width - gap * (aspects.length - 1)) / sum;
}

function sanitize(aspects: number[], fallback: number): number[] {
  return aspects.map((a) => (Number.isFinite(a) && a > 0 ? a : fallback));
}

function build(aspects: number[], counts: number[], o: Required<RowOptions>, effMax: number): Row[] {
  const rows: Row[] = [];
  const maxH = o.maxHeightRatio * o.targetHeight;
  let at = 0;
  counts.forEach((k, r) => {
    const indices = Array.from({ length: k }, (_, j) => at + j);
    const a = indices.map((i) => aspects[i]);
    at += k;
    const hFull = fillHeight(a, o.width, o.gap);
    const isLast = r === counts.length - 1;
    const orphanRules = counts.length > 1 && effMax > 1 && isLast;
    let height: number;
    let align: Row["align"];
    if (orphanRules && (k < 2 || o.finalRow === "start")) {
      height = Math.min(hFull, o.targetHeight);
      align = height === hFull ? "stretch" : "start";
    } else if (hFull > maxH) {
      height = maxH;
      align = "center";
    } else {
      height = hFull;
      align = "stretch";
    }
    rows.push({ indices, height, widths: a.map((x) => x * height), align });
  });
  return rows;
}

/**
 * Lay out images (given by aspect ratio, width / height) as justified rows.
 * Reduces images per row on narrow containers so rows do not collapse.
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
  const aspects = sanitize(aspectsIn, o.fallbackAspect);
  let max = Math.min(Math.max(1, Math.floor(o.maxPerRow)), n);
  for (;;) {
    const counts = splitCounts(n, max);
    const rows = build(aspects, counts, o, max);
    const collapsed = max > 1 && counts.some((k, r) => {
      if (k < 2) return false;
      const idx = rows[r].indices.map((i) => aspects[i]);
      return fillHeight(idx, o.width, o.gap) < o.minHeightRatio * o.targetHeight;
    });
    if (!collapsed || max === 1) return rows;
    max--;
  }
}
