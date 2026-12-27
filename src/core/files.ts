// Pure helpers for image files: telling them by path, naming ones that arrive from the clipboard, a drop or
// the file picker, whether a text mentions a file, and listing the vault's pictures for the image tray, in order.
// No DOM, no Obsidian imports.
import { isImageTarget } from "./params.ts";

const MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/bmp": "bmp",
  "image/avif": "avif",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/tiff": "tiff",
};

export function extensionForMime(mime: string): string | null {
  return MIME_EXT[mime.toLowerCase()] ?? null;
}

/** Obsidian's own pattern for pasted images, e.g. "Pasted image 20260129153045.png". */
export function pastedImageName(d: Date, ext: string): string {
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  return `Pasted image ${stamp}.${ext}`;
}

/** Remove characters that are not allowed in a vault file name or would break a link. */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  return base.replace(/[:*?"<>|#^[\]]/g, "-").replace(/\s+/g, " ").trim();
}

/**
 * True when the file at a vault path (or with this name on disk) is an image, by its extension. A path is
 * not link text: a `#`, `^` or `?` in it is part of a name, so only the extension is put to `isImageTarget`.
 */
export function isImagePath(path: string): boolean {
  const ext = /\.[a-z0-9]+$/i.exec(path);
  return ext !== null && isImageTarget(ext[0]);
}

/** True for an image by MIME type, or failing that by file extension. */
export function isImageFile(f: { name: string; type: string }): boolean {
  return f.type.toLowerCase().startsWith("image/") || isImagePath(f.name);
}

/**
 * The name to save a new image under. Real file names from disk are kept (cleaned). Anonymous
 * clipboard images ("image.png", or no name) get Obsidian's "Pasted image <time>" name.
 */
export function nameForNewImage(f: { name: string; type: string }, now: Date): string {
  const cleaned = cleanFileName(f.name);
  const extMatch = /\.([A-Za-z0-9]+)$/.exec(cleaned);
  const ext = (extMatch?.[1] ?? extensionForMime(f.type) ?? "png").toLowerCase();
  const generic = cleaned === "" || /^image(\.[A-Za-z0-9]+)?$/i.test(cleaned) || /^blob$/i.test(cleaned);
  if (generic) return pastedImageName(now, ext);
  return extMatch ? cleaned : `${cleaned}.${ext}`;
}

/**
 * Whether `text`, a note's or a canvas's, has the file name anywhere in it. Links are written in several
 * ways, so both are first put in one form. It leans towards yes: a name inside a longer one, or in plain
 * words, counts too.
 */
export function mentionsFile(text: string, name: string): boolean {
  return linkForm(text).includes(linkForm(name));
}

/** One character as links encode it, in UTF-8. */
const ENCODED = /%[0-7][\da-f]|%[c-f][\da-f](?:%[89ab][\da-f])+/gi;

/** `s` without JSON and Markdown escapes or link encoding, in one case (links ignore it), accent form and kind of space. */
function linkForm(s: string): string {
  return s
    .replace(/\\u([\da-f]{4})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\/g, "")
    // A name may have a percent code of its own, which a link encodes once more ("%20" as "%2520").
    .replace(/%(?:25)+/g, "%")
    .replace(ENCODED, (code) => { try { return decodeURIComponent(code); } catch { return code; } })
    .replace(/\s+/g, " ")
    .toLowerCase()
    .normalize("NFC");
}

/** Which pictures the editor's image tray shows: every one, those this note links to, or those in its folder. */
export type TrayFilter = "all" | "note" | "folder";

/** The folder part of a vault path ("" at the top of the vault). */
export function folderOf(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

/** The orders the image tray offers, as Obsidian's file explorer does: file name, modified and created time, both ways. */
export const TRAY_ORDERS = ["name-az", "name-za", "modified-new", "modified-old", "created-new", "created-old"] as const;
export type TrayOrder = (typeof TRAY_ORDERS)[number];

export interface TrayCandidate { path: string; stat: { mtime: number; ctime: number } }

/** Compares names as Obsidian's file explorer does: ignoring case, and with 9 before 10. */
const names = new Intl.Collator(undefined, { usage: "sort", sensitivity: "base", numeric: true });

/** A path's file name without its folder or extension. */
const baseName = (path: string): string => path.slice(path.lastIndexOf("/") + 1).replace(/\.[^.]*$/, "");

/** `files` in the given order, as a new list. Images with the same time are listed by name. */
function inOrder<F extends TrayCandidate>(files: readonly F[], order: TrayOrder): F[] {
  type Item = { f: F; name: string };
  const byName = (a: Item, c: Item) => names.compare(a.name, c.name);
  const compare: Record<TrayOrder, (a: Item, c: Item) => number> = {
    "name-az": byName,
    "name-za": (a, c) => byName(c, a),
    "modified-new": (a, c) => c.f.stat.mtime - a.f.stat.mtime || byName(a, c),
    "modified-old": (a, c) => a.f.stat.mtime - c.f.stat.mtime || byName(a, c),
    "created-new": (a, c) => c.f.stat.ctime - a.f.stat.ctime || byName(a, c),
    "created-old": (a, c) => a.f.stat.ctime - c.f.stat.ctime || byName(a, c),
  };
  return files.map((f) => ({ f, name: baseName(f.path) })).sort(compare[order]).map((x) => x.f);
}

/**
 * The image tray's pictures: the vault's images narrowed by the filter, in the chosen order. A search
 * (`score` gives a path's match score, or null for no match) keeps its matches, best match first; equally
 * good matches stay in the chosen order.
 */
export function trayPictures<F extends TrayCandidate>(
  files: readonly F[],
  o: { filter: TrayFilter; order: TrayOrder; sourcePath: string; linked: (path: string) => boolean; query: string; score: (query: string) => (path: string) => number | null },
): F[] {
  // Not `isImagePath`: a picture with #, ^ or ? in its path is left out, as the link written for it may not load.
  let list = files.filter((f) => isImageTarget(f.path));
  if (o.filter === "note") list = list.filter((f) => o.linked(f.path));
  else if (o.filter === "folder") list = list.filter((f) => folderOf(f.path) === folderOf(o.sourcePath));
  list = inOrder(list, o.order);
  const q = o.query.trim();
  if (!q) return list;
  const match = o.score(q);
  return list
    .map((f) => ({ f, s: match(f.path) }))
    .filter((x): x is { f: F; s: number } => x.s !== null)
    .sort((a, c) => c.s - a.s)
    .map((x) => x.f);
}

/** How many images the tray draws at a time: the rest follow as it is scrolled. */
export const TRAY_BATCH = 60;

/** How many of the tray's `total` images to draw so that `want` of them are there: whole batches, at least one. */
export function trayCount(total: number, want: number): number {
  return Math.min(total, Math.max(1, Math.ceil(want / TRAY_BATCH)) * TRAY_BATCH);
}
