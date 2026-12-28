// Everything a collage on the page is drawn from, as one object that is also its redraw key: what was
// read from the callout, the layout worked out from it, and the settings in force. Pure; no DOM, no
// Obsidian imports.
import type { Point } from "./focus.ts";
import type { CollageOverrides } from "./overrides.ts";
import { galleryRowSettings, type CollageCaptions, type GalleryRowSettings, type PatchworkSettings } from "./settings.ts";
import { collageGeometry, type CollageGeometry, type Template } from "./templates.ts";

/** One picture of a collage, as it is drawn. */
export interface CollagePicture {
  /** Shape (width / height); NaN until the picture has loaded. */
  aspect: number;
  focus?: Point;
  /** Shape forced on its cell where it is shown in the gallery after the collage. */
  crop?: number;
  caption?: string;
  /** Its name for screen readers. */
  name: string;
}

/** What is read from a collage's callout on the page. */
export interface CollageRead {
  /** The layout the header names (null for Auto), also shown in the badge when another is used. */
  templateId: string | null;
  /** This collage's own settings (callout metadata), which win over the plugin defaults. */
  own: CollageOverrides;
  /** Its pictures, in note order. */
  pictures: CollagePicture[];
  inEditor: boolean;
}

/**
 * Everything a collage is drawn from. The page draws a collage again when this object, as text
 * (`collageKey`), differs from the last draw's, and draws from this alone, so whatever the drawing
 * depends on is in the key: add to it here, never beside it.
 */
export interface CollageInputs extends CollageRead {
  /** The template in use, the overall shape and each cell's shape, after the height setting. */
  geometry: CollageGeometry;
  captions: CollageCaptions;
  /** Pictures open the lightbox from the keyboard (Reading view, with the lightbox on). */
  openable: boolean;
  /** Settings of the gallery that shows the pictures past the template's last cell; null when there are none. */
  extras: GalleryRowSettings | null;
}

export function collageInputs(read: CollageRead, templates: Template[], settings: PatchworkSettings): CollageInputs {
  const { own, pictures } = read;
  // Auto picks the overall shape that crops these images least; an explicit template keeps its own.
  // The height multiplier (the collage's own, else the plugin default) then scales the height.
  const geometry = collageGeometry(read.templateId, pictures.map((p) => p.aspect), templates, own, settings.collageHeight);
  return {
    ...read,
    geometry,
    captions: own.captions ?? settings.collageCaptions,
    openable: !read.inEditor && settings.lightbox,
    extras: geometry.template && pictures.length > geometry.template.count ? galleryRowSettings(settings) : null,
  };
}

/** The text two draws of a collage are compared by. */
export function collageKey(inputs: CollageInputs): string {
  return JSON.stringify(inputs);
}
