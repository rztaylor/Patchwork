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
