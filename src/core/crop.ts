// Pure: a picture's forced shape (`pw:crop`): its ratio, how it is written, and the shapes the editor
// offers. No DOM, no Obsidian imports.

export interface CropRatio { w: number; h: number }

/** The shapes the editor offers for a gallery image, in menu order. Any other ratio can be written by hand. */
export const CROP_PRESETS: { value: string; label: string; group: "Landscape" | "Portrait" | null }[] = [
  { value: "1:1", label: "Square 1:1", group: null },
  { value: "4:3", label: "4:3", group: "Landscape" },
  { value: "3:2", label: "3:2", group: "Landscape" },
  { value: "16:9", label: "16:9", group: "Landscape" },
  { value: "3:4", label: "3:4", group: "Portrait" },
  { value: "2:3", label: "2:3", group: "Portrait" },
];

/** Width over height of a crop, or undefined when the image keeps its own shape. */
export function cropAspect(c: CropRatio | undefined): number | undefined {
  return c ? c.w / c.h : undefined;
}

/** The crop as the parameter value (`16:9`). */
export function formatCrop(c: CropRatio): string {
  return `${c.w}:${c.h}`;
}

/**
 * Which shape the editor shows as chosen: "" for none, the preset with the same ratio (so `32:18`
 * shows as 16:9), or the ratio as written, marked custom, when no preset matches.
 */
export function cropChoice(c: CropRatio | undefined): { value: string; custom: boolean } {
  if (!c) return { value: "", custom: false };
  const a = c.w / c.h;
  const preset = CROP_PRESETS.find((p) => {
    const [w, h] = p.value.split(":").map(Number);
    return Math.abs(w / h - a) < 1e-9;
  });
  return preset ? { value: preset.value, custom: false } : { value: formatCrop(c), custom: true };
}
