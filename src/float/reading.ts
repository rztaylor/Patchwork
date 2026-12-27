// Reading view (and print): float the pictures marked pw:float, centre those marked pw:center, crop
// those marked pw:crop and show the captions of those marked pw:captions, where they stand, inside their own paragraph. Paragraphs are never split, so Obsidian's section list is left alone.
import { embedParams, isImageEmbed } from "../gallery/embeds";
import { floatWidth, noFloatSelector, singleCaptionOf, singleCropOf } from "../core/float";
import type { PatchworkSettings } from "../core/settings";
import { clearCenter, clearCrop, clearFloat, clearSingleCaption, setCenter, setCrop, setFloat, setSingleCaption } from "./apply";
import { followWindow, isHTMLElement, watchChildren } from "../dom";

export interface FloatContext {
  settings: PatchworkSettings;
  /** Register a cleanup that runs when Obsidian discards the rendered section. */
  addCleanup: (host: HTMLElement, fn: () => void) => void;
}

/**
 * Pictures may float, be centred or be cropped only in a top-level paragraph: Reading view's elements for
 * each place core says they may not (`NO_FLOAT_PLACES`). Galleries are found by their wrapper, so the
 * gallery post-processor must run before this one (main.ts registers it first).
 */
const NOT_HERE = noFloatSelector({
  list: "li",
  quote: "blockquote",
  callout: ".callout",
  table: "table",
  link: "a",
  gallery: ".patchwork-gallery",
  collage: ".patchwork-collage",
});

/** Process one rendered section. Never throws; on any problem the default rendering stays. */
export function processFloats(el: HTMLElement, ctx: FloatContext): void {
  try {
    // Where a text wrap ends (styles.css, only in a view that holds a floated picture): a table's box, which
    // scrolls on its own, and any paragraph with a picture in it, floated or not, in a list or callout too.
    el.querySelectorAll("table").forEach((table) => { if (table.parentElement?.tagName === "DIV") table.parentElement.addClass("patchwork-table-box"); });
    el.querySelectorAll<HTMLElement>("p").forEach((p) => {
      if (p.querySelector(":scope > :is(.internal-embed, img)")) p.addClass("patchwork-picture-para");
      if (p.closest(NOT_HERE)) return;
      for (const node of Array.from(p.children)) {
        if (!isHTMLElement(node) || !isImageEmbed(node) || node.querySelector("a")) continue;
        const params = embedParams(node);
        if (params.float) {
          const spec = { side: params.float, width: floatWidth(params, ctx.settings.floatWidth), radius: ctx.settings.radius };
          // Floated again in each window the paragraph comes into, whose observer then watches its width.
          const unfollow = followWindow(p, () => { setFloat(node, spec, p); return () => {}; });
          p.addClass("patchwork-picture-para");
          ctx.addCleanup(node, () => { unfollow(); clearFloat(node); });
        } else if (params.center) {
          setCenter(node);
          ctx.addCleanup(node, () => clearCenter(node));
        }
        const crop = singleCropOf(params);
        if (crop) {
          setCrop(node, crop);
          // The crop is aimed from the image's shape, and Obsidian adds the <img> after rendering: aim it then.
          const stop = watchChildren(node, true, () => setCrop(node, crop));
          ctx.addCleanup(node, () => { stop(); clearCrop(node); });
        }
        const text = singleCaptionOf(params);
        if (text) {
          const caption = { mode: ctx.settings.singleCaptions, text };
          setSingleCaption(node, caption);
          // Obsidian fills the embed with its <img> after rendering, which drops the caption: put it back.
          const stop = watchChildren(node, false, () => setSingleCaption(node, caption));
          ctx.addCleanup(node, () => { stop(); clearSingleCaption(node); });
        }
      }
    });
  } catch (e) {
    console.warn("Patchwork: reading-view float failed, leaving default rendering", e);
  }
}
