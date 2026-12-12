// The plan of one auto-gallery at a given width: its justified rows, each picture's cell (width, shape
// and print share), the caption bands and the total height. The page draws from it, and the editor's
// Position view takes a picture's cell shape from it, so the focal point a user saves is the one they
// see. Pure; no DOM.
import { captionBands, layoutGalleryRows } from "./rows.ts";

export interface GalleryPlanOptions {
  /** Each picture's own shape (width / height), NaN while unknown. */
  aspects: number[];
  /** The shape forced on a picture's cell (`pw:crop`), if any; it wins over the picture's own. */
  crops?: (number | undefined)[];
  width: number;
  gap: number;
  maxPerRow: number;
  rowHeight: number;
  /** With captions underneath: whether picture i has a caption to show. Omit otherwise. */
  hasCaption?: (i: number) => boolean;
}

export interface PlannedCell {
  /** The picture (index into the gallery). */
  index: number;
  /** Width in px; the row's widths and gaps add up to the gallery's width times the row's fill. */
  width: number;
  /** The cell's shape (width / height): what the picture is cropped to. */
  aspect: number;
  /** The cell's share of its row's picture width, for print (which sizes rows from the page). */
  share: number;
}

export interface PlannedRow {
  /** Height of the pictures in px (any caption band is extra). */
  height: number;
  /** A caption band under the row: some picture in it has a caption shown underneath. */
  band: boolean;
  /** Row height over its total picture width, for print. */
  heightShare: number;
  /** The row's width (pictures and gaps) as a share of the gallery's: 1, or less for a capped row the page centres. */
  fill: number;
  cells: PlannedCell[];
}

export interface GalleryPlan {
  rows: PlannedRow[];
  /** Height of the pictures and the gaps between rows, in px, without caption bands. */
  height: number;
  /** How many rows carry a caption band. */
  bands: number;
}

/** Plan a gallery: rows, cells, caption bands and height. */
export function planGallery(o: GalleryPlanOptions): GalleryPlan {
  // A cropped picture's cell takes the crop's shape, known even before the picture loads.
  const shapes = o.aspects.map((a, i) => o.crops?.[i] ?? a);
  const rows = layoutGalleryRows(shapes, { width: o.width, gap: o.gap, maxPerRow: o.maxPerRow, rowHeight: o.rowHeight });
  const bands = o.hasCaption ? captionBands(rows, o.hasCaption) : rows.map(() => false);
  const planned = rows.map((r, ri): PlannedRow => {
    const pictures = r.widths.reduce((a, b) => a + b, 0);
    return {
      height: r.height,
      band: bands[ri],
      heightShare: pictures > 0 ? r.height / pictures : 0,
      fill: r.cropped ? Math.min(1, (pictures + o.gap * (r.widths.length - 1)) / o.width) : 1,
      cells: r.indices.map((index, j) => ({
        index,
        width: r.widths[j],
        aspect: r.height > 0 ? r.widths[j] / r.height : NaN,
        share: pictures > 0 ? r.widths[j] / pictures : 0,
      })),
    };
  });
  return {
    rows: planned,
    height: rows.reduce((sum, r) => sum + r.height, 0) + o.gap * Math.max(0, rows.length - 1),
    bands: planned.filter((r) => r.band).length,
  };
}

/** The shape of picture i's cell in a plan, or undefined when it is in no row. */
export function plannedCellAspect(plan: GalleryPlan, i: number): number | undefined {
  for (const row of plan.rows) {
    const cell = row.cells.find((c) => c.index === i);
    if (cell) return Number.isFinite(cell.aspect) ? cell.aspect : undefined;
  }
  return undefined;
}
