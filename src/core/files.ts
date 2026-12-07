// Pure helpers for naming images that arrive from the clipboard, a drop or the file picker.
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

/** True for an image by MIME type, or failing that by file extension. */
export function isImageFile(f: { name: string; type: string }): boolean {
  return f.type.toLowerCase().startsWith("image/") || isImageTarget(f.name);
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

/** Which pictures the editor's image tray shows: every one, those this note links to, or those in its folder. */
export type TrayFilter = "all" | "note" | "folder";

/** The folder part of a vault path ("" at the top of the vault). */
export function folderOf(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

export interface TrayCandidate { path: string; stat: { mtime: number } }

/**
 * The image tray's pictures: the vault's images narrowed by the filter, then by a search (`score` gives a
 * path's match score, or null for no match) best match first, or without a search newest first.
 */
export function trayPictures<F extends TrayCandidate>(
  files: readonly F[],
  o: { filter: TrayFilter; sourcePath: string; linked: (path: string) => boolean; query: string; score: (query: string) => (path: string) => number | null },
): F[] {
  let list = files.filter((f) => isImageTarget(f.path));
  if (o.filter === "note") list = list.filter((f) => o.linked(f.path));
  else if (o.filter === "folder") list = list.filter((f) => folderOf(f.path) === folderOf(o.sourcePath));
  const q = o.query.trim();
  if (!q) return list.sort((a, c) => c.stat.mtime - a.stat.mtime);
  const match = o.score(q);
  return list
    .map((f) => ({ f, s: match(f.path) }))
    .filter((x): x is { f: F; s: number } => x.s !== null)
    .sort((a, c) => c.s - a.s)
    .map((x) => x.f);
}
