// Collage template data, validation, crop-loss scoring and selection. Pure, no DOM.

export interface Template {
  id: string;
  count: number;
  name: string;
  /** "w/h" */
  aspect: string;
  /** Space-separated "Nfr" tracks. */
  columns: string;
  rows: string;
  /** grid-template-areas rows; letters a..i map to images 1..9. */
  areas: string[];
}

export type Validation = { ok: true; template: Template } | { ok: false; reason: string };

const FR = /^\d+(?:\.\d+)?fr$/;
const LETTERS = "abcdefghi";

/** The grid area name of image i (0-based) in a template: "a" for the first, up to "i" for the ninth. */
export function cellArea(i: number): string {
  return LETTERS[i] ?? "";
}

/** A template's (or band's) areas as a CSS `grid-template-areas` value. */
export function gridAreas(areas: string[]): string {
  return areas.map((a) => `'${a}'`).join(" ");
}

export function parseAspect(s: string): number | null {
  const m = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(String(s).trim());
  if (!m || +m[1] <= 0 || +m[2] <= 0) return null;
  return +m[1] / +m[2];
}

function tracks(s: string): number[] | null {
  const parts = s.trim().split(/\s+/);
  if (!parts.length || !parts.every((p) => FR.test(p))) return null;
  return parts.map((p) => parseFloat(p));
}

export function validateTemplate(x: unknown): Validation {
  const bad = (reason: string): Validation => ({ ok: false, reason });
  if (typeof x !== "object" || x === null) return bad("not an object");
  const t = x as Record<string, unknown>;
  if (typeof t.id !== "string" || !/^[a-z0-9][a-z0-9_-]*$/.test(t.id)) return bad("id must be lowercase letters, digits, - or _");
  if (typeof t.count !== "number" || !Number.isInteger(t.count) || t.count < 2 || t.count > 9) return bad("count must be an integer from 2 to 9");
  if (typeof t.name !== "string" || !t.name) return bad("name is required");
  if (typeof t.aspect !== "string" || parseAspect(t.aspect) === null) return bad("aspect must look like 3/2");
  if (typeof t.columns !== "string" || typeof t.rows !== "string") return bad("columns and rows must be strings");
  const cols = tracks(t.columns);
  const rows = tracks(t.rows);
  if (!cols) return bad("columns must be fr tracks such as '2fr 1fr'");
  if (!rows) return bad("rows must be fr tracks such as '1fr 1fr'");
  if (!Array.isArray(t.areas) || !t.areas.every((a) => typeof a === "string")) return bad("areas must be an array of strings");
  const grid = t.areas.map((r) => r.trim().split(/\s+/));
  if (grid.length !== rows.length) return bad("areas row count must match rows");
  if (!grid.every((r) => r.length === cols.length)) return bad("every areas row must have one entry per column");
  const seen = new Map<string, { c0: number; c1: number; r0: number; r1: number; n: number }>();
  grid.forEach((row, r) => row.forEach((ch, c) => {
    if (ch.length !== 1 || !LETTERS.includes(ch)) return;
    const b = seen.get(ch) ?? { c0: c, c1: c, r0: r, r1: r, n: 0 };
    b.c0 = Math.min(b.c0, c); b.c1 = Math.max(b.c1, c);
    b.r0 = Math.min(b.r0, r); b.r1 = Math.max(b.r1, r);
    b.n++;
    seen.set(ch, b);
  }));
  if (grid.some((row) => row.some((ch) => ch.length !== 1 || !LETTERS.includes(ch)))) return bad("areas may only use letters a to i");
  const expected = LETTERS.slice(0, t.count).split("");
  if (seen.size !== t.count || !expected.every((l) => seen.has(l))) return bad(`areas must use exactly the letters ${expected.join("")}`);
  for (const [l, b] of seen) {
    if ((b.c1 - b.c0 + 1) * (b.r1 - b.r0 + 1) !== b.n) return bad(`area ${l} is not a rectangle`);
  }
  return {
    ok: true,
    template: { id: t.id, count: t.count, name: t.name, aspect: t.aspect, columns: t.columns, rows: t.rows, areas: [...t.areas] },
  };
}

/** Validate a JSON array of templates. Invalid and duplicate entries are dropped with a reason. */
export function parseTemplateList(json: unknown): { templates: Template[]; errors: string[] } {
  const errors: string[] = [];
  const templates: Template[] = [];
  if (!Array.isArray(json)) return { templates, errors: ["template list is not an array"] };
  const ids = new Set<string>();
  json.forEach((item, i) => {
    const v = validateTemplate(item);
    if (!v.ok) { errors.push(`template #${i + 1}: ${v.reason}`); return; }
    if (ids.has(v.template.id)) { errors.push(`template #${i + 1}: duplicate id ${v.template.id}`); return; }
    ids.add(v.template.id);
    templates.push(v.template);
  });
  return { templates, errors };
}

/**
 * Aspect ratio (width / height) of each cell, ignoring gaps. Index 0 is image 1. `aspect` overrides the
 * template's own overall shape: cell widths scale with it while heights stay fixed.
 */
export function cellAspects(t: Template, aspect?: number): number[] {
  const cols = tracks(t.columns)!;
  const rows = tracks(t.rows)!;
  const colSum = cols.reduce((a, b) => a + b, 0);
  const rowSum = rows.reduce((a, b) => a + b, 0);
  const total = aspect ?? parseAspect(t.aspect)!;
  const grid = t.areas.map((r) => r.trim().split(/\s+/));
  return LETTERS.slice(0, t.count).split("").map((l) => {
    let c0 = Infinity, c1 = -1, r0 = Infinity, r1 = -1;
    grid.forEach((row, r) => row.forEach((ch, c) => {
      if (ch === l) { c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
    }));
    const w = cols.slice(c0, c1 + 1).reduce((a, b) => a + b, 0) / colSum;
    const h = rows.slice(r0, r1 + 1).reduce((a, b) => a + b, 0) / rowSum;
    return (w * total) / h;
  });
}

/** A horizontal slice of a template made of whole rows, with no picture crossing its top or bottom edge. */
export interface Band {
  /** grid-template-rows for the slice. */
  rows: string;
  /** grid-template-areas rows for the slice. */
  areas: string[];
  /** Number of row tracks, so the slice holds tracks - 1 gaps. */
  tracks: number;
  /** The slice's fraction of the template's total row height (gaps aside). */
  share: number;
}

/**
 * Split a template at every horizontal grid line that no picture spans. A printed collage may only
 * continue on the next page at these lines, so no picture is ever cut by a page break. A template
 * with no such line is one band.
 */
export function templateBands(t: Template): Band[] {
  const rows = tracks(t.rows)!;
  const rowSum = rows.reduce((a, b) => a + b, 0);
  const rowNames = t.rows.trim().split(/\s+/);
  const grid = t.areas.map((r) => r.trim().split(/\s+/));
  const bands: Band[] = [];
  let start = 0;
  for (let r = 1; r <= grid.length; r++) {
    const cut = r === grid.length || grid[r].every((ch, c) => ch !== grid[r - 1][c]);
    if (!cut) continue;
    const slice = rows.slice(start, r);
    bands.push({
      rows: rowNames.slice(start, r).join(" "),
      areas: t.areas.slice(start, r),
      tracks: r - start,
      share: slice.reduce((a, b) => a + b, 0) / rowSum,
    });
    start = r;
  }
  return bands;
}

/**
 * The pictures (0-based, note order) drawn in each of a template's bands, in the order the page holds
 * them. Read band by band, the page order can differ from the note's: 3e ("b c" over "a a") holds the
 * second, third, then first picture.
 */
export function bandCells(t: Template): number[][] {
  return templateBands(t).map((b) => {
    const letters = new Set(b.areas.join(" ").split(/\s+/));
    const cells: number[] = [];
    for (let i = 0; i < t.count; i++) if (letters.has(cellArea(i))) cells.push(i);
    return cells;
  });
}

/** Fraction of the image's area removed when cropped to fill a cell (0 = no loss). */
export function cropLoss(imageAspect: number, cellAspect: number): number {
  if (!(imageAspect > 0) || !(cellAspect > 0)) return 0;
  return 1 - Math.min(imageAspect, cellAspect) / Math.max(imageAspect, cellAspect);
}

export function totalCropLoss(imageAspects: number[], t: Template, aspect?: number): number {
  const cells = cellAspects(t, aspect);
  return cells.reduce((sum, c, i) => sum + cropLoss(imageAspects[i], c), 0);
}

/** Template with least total crop loss among those whose count equals the images'. Ties keep list order. */
export function pickBest(imageAspects: number[], candidates: Template[]): Template | null {
  let best: Template | null = null;
  let bestLoss = Infinity;
  for (const t of candidates) {
    const loss = totalCropLoss(imageAspects, t);
    if (loss < bestLoss - 1e-9) { best = t; bestLoss = loss; }
  }
  return best;
}

/** Overall shapes an Auto collage may take (width / height). */
export const AUTO_ASPECT_MIN = 0.6;
export const AUTO_ASPECT_MAX = 2.4;
/** A mild preference for moderate shapes; only breaks ties between layouts that crop equally. */
const COMFORT_ASPECT = 1.35;
const SHAPE_BIAS = 0.02;

const shapeScore = (loss: number, aspect: number) => loss + SHAPE_BIAS * Math.abs(Math.log(aspect / COMFORT_ASPECT));

/**
 * The overall shape that crops these images least in this template, within the allowed range. Among
 * equal crops the more moderate shape wins; the template's own shape is always a candidate.
 */
export function bestAspect(imageAspects: number[], t: Template): { aspect: number; loss: number } {
  const own = parseAspect(t.aspect)!;
  let best = { aspect: own, loss: totalCropLoss(imageAspects, t, own) };
  let bestScore = shapeScore(best.loss, own);
  const consider = (a: number) => {
    const loss = totalCropLoss(imageAspects, t, a);
    const score = shapeScore(loss, a);
    if (score < bestScore - 1e-9) { best = { aspect: a, loss }; bestScore = score; }
  };
  const steps = 120;
  const lo = Math.log(AUTO_ASPECT_MIN), hi = Math.log(AUTO_ASPECT_MAX);
  for (let k = 0; k <= steps; k++) consider(Math.exp(lo + ((hi - lo) * k) / steps));
  // Refine around the best coarse candidate.
  const centre = best.aspect;
  for (let k = -40; k <= 40; k++) consider(Math.min(AUTO_ASPECT_MAX, Math.max(AUTO_ASPECT_MIN, centre * (1 + k * 0.0012))));
  return best;
}

/**
 * Where a layout picked by hand stands against the shape that crops its pictures least (`best`, from
 * bestAspect): "fitted" when its kept shape (`pw:aspect`) is that shape, "best" when it keeps no shape and
 * its designed one already is, otherwise "unfitted". Kept shapes are written to three decimals.
 */
export function layoutFit(kept: number | undefined, designed: number, best: number): "fitted" | "best" | "unfitted" {
  const same = (a: number) => Math.abs(a / best - 1) < 1e-3;
  if (kept !== undefined) return same(kept) ? "fitted" : "unfitted";
  return same(designed) ? "best" : "unfitted";
}

/** Template and overall shape with the best score (least crop, then most moderate shape); ties keep list order. */
export function pickBestAdaptive(imageAspects: number[], candidates: Template[]): { template: Template; aspect: number; loss: number } | null {
  let best: { template: Template; aspect: number; loss: number } | null = null;
  let bestScore = Infinity;
  for (const t of candidates) {
    const r = bestAspect(imageAspects, t);
    const score = shapeScore(r.loss, r.aspect);
    if (score < bestScore - 1e-9) { best = { template: t, aspect: r.aspect, loss: r.loss }; bestScore = score; }
  }
  return best;
}

/** Available count closest to n; ties prefer the smaller count (no empty cells). */
export function nearestCount(n: number, counts: number[]): number | null {
  let best: number | null = null;
  for (const c of counts) {
    if (best === null) { best = c; continue; }
    const d = Math.abs(c - n), bd = Math.abs(best - n);
    if (d < bd || (d === bd && c < best)) best = c;
  }
  return best;
}

export interface Resolved {
  /** Null when there are fewer than 2 images (render the lone image plainly). */
  template: Template | null;
  /** Requested template exists but its count differs from the number of images. */
  mismatch: boolean;
  /** Requested id was given but not found (fell back to auto). */
  unknownId: boolean;
  /** Indices of images that do not fit the template and should be stacked after it. */
  overflow: number[];
  /**
   * Overall shape (width / height) chosen to crop the images least, when the layout was picked
   * automatically; null means use the template's own shape (an explicit template that fits).
   */
  aspect: number | null;
}

/**
 * Choose the template for a collage block.
 * requestedId null means auto. Never drops images from the note: extras go to `overflow` (a collage
 * holds at most 9; the renderer shows the extras as a gallery after it).
 */
export function resolveTemplate(
  requestedId: string | null,
  imageAspects: number[],
  templates: Template[],
  keptAspect?: number,
): Resolved {
  const n = imageAspects.length;
  if (n < 2 || templates.length === 0) return { template: null, mismatch: false, unknownId: false, overflow: [], aspect: null };
  const requested = requestedId ? templates.find((t) => t.id === requestedId) : undefined;
  const unknownId = requestedId !== null && !requested;
  // An explicit template keeps its designed shape, unless the block kept one from Auto.
  if (requested && requested.count === n) {
    return { template: requested, mismatch: false, unknownId: false, overflow: [], aspect: keptAspect ?? null };
  }
  const count = nearestCount(n, [...new Set(templates.map((t) => t.count))])!;
  const pool = templates.filter((t) => t.count === count);
  const picked = pickBestAdaptive(imageAspects.slice(0, count), pool);
  const template = picked?.template ?? pool[0];
  const overflow = n > count ? Array.from({ length: n - count }, (_, i) => count + i) : [];
  return { template, mismatch: !!requested, unknownId, overflow, aspect: picked?.aspect ?? null };
}

/**
 * The overall shape (width / height) a collage is drawn at: Auto's chosen shape or the template's
 * designed one, with the height scaled by `heightMultiplier` (1 keeps it, 1.2 is 20% taller, 0.8 shorter).
 */
export function collageAspect(r: Resolved, heightMultiplier = 1): number | null {
  if (!r.template) return null;
  return scaledAspect(r.aspect ?? parseAspect(r.template.aspect)!, heightMultiplier);
}

/**
 * A collage's shape (width / height) at a height setting, from its shape before it: the page, the gear
 * popover's preview and the editor's preview all scale it this way. A height of 0 or less keeps the shape.
 */
export function scaledAspect(base: number, heightMultiplier: number): number {
  return base / (heightMultiplier > 0 ? heightMultiplier : 1);
}

/**
 * The layout the editor's layout strip marks as chosen: null for Auto (no template id), the id when it is
 * one of the layouts offered for this many pictures, and "" (none marked) when it is not.
 */
export function layoutChoice(templateId: string | null, offered: readonly { id: string }[]): string | null {
  if (templateId === null) return null;
  return offered.some((t) => t.id === templateId) ? templateId : "";
}

/** Shape (width / height) assumed for a picture that has not loaded yet, so a collage can be laid out before it has. */
export const UNKNOWN_ASPECT = 1.5;

export interface CollageGeometry extends Resolved {
  /** The image shapes the layout was worked out from: unknown ones are UNKNOWN_ASPECT. */
  imageAspects: number[];
  /** Overall shape before the height setting (Auto's choice, a kept `pw:aspect` or the designed shape); null without a template. */
  baseAspect: number | null;
  /** Overall shape the collage is drawn at, after the height setting; null without a template. */
  shape: number | null;
  /** Shape of each template cell at that size (index 0 is image 1); empty without a template. */
  cells: number[];
}

/**
 * Everything about a collage's layout that the page and the editor dialog both draw: the template,
 * the overall shape and the shape of every cell. `imageAspects` may hold NaN or undefined for pictures
 * that have not loaded; `own` is the collage's kept shape and height override, `defaultHeight` the
 * plugin's height setting. One function, so the dialog's preview always matches the page.
 */
export function collageGeometry(
  templateId: string | null,
  imageAspects: (number | undefined)[],
  templates: Template[],
  own: { aspect?: number; height?: number },
  defaultHeight: number,
): CollageGeometry {
  const known = imageAspects.map((a) => (a !== undefined && Number.isFinite(a) && a > 0 ? a : UNKNOWN_ASPECT));
  const r = resolveTemplate(templateId, known, templates, own.aspect);
  const baseAspect = collageAspect(r, 1);
  const shape = collageAspect(r, own.height ?? defaultHeight);
  const cells = r.template && shape !== null ? cellAspects(r.template, shape) : [];
  return { ...r, imageAspects: known, baseAspect, shape, cells };
}
