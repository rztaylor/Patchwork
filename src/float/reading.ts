// Reading view (and print): float the pictures marked pw:float, and centre those marked pw:center, where
// they stand, inside their own paragraph. Paragraphs are never split, so Obsidian's section list is left alone.
import { parseAlt, isImageTarget } from "../core/params";
import { floatWidth } from "../core/float";
import type { PatchworkSettings } from "../core/settings";
import { clearCenter, clearFloat, setCenter, setFloat } from "./apply";

export interface FloatContext {
  settings: PatchworkSettings;
  /** Register a cleanup that runs when Obsidian discards the rendered section. */
  addCleanup: (host: HTMLElement, fn: () => void) => void;
}

/** Pictures may float or be centred only in a top-level paragraph: not in lists, quotes, callouts, tables or links. */
const NOT_HERE = "li, blockquote, .callout, table, a, .patchwork-gallery, .patchwork-collage";

function isImageEmbed(node: Element): boolean {
  if (node.tagName === "IMG") return true;
  if (!node.matches("span.internal-embed, span.image-embed, div.internal-embed")) return false;
  return node.classList.contains("image-embed") || !!node.querySelector("img") || isImageTarget(node.getAttribute("src") ?? "");
}

/** Process one rendered section. Never throws; on any problem the default rendering stays. */
export function processFloats(el: HTMLElement, ctx: FloatContext): void {
  try {
    el.querySelectorAll<HTMLElement>("p").forEach((p) => {
      if (p.closest(NOT_HERE)) return;
      for (const node of Array.from(p.children)) {
        if (!(node.instanceOf(HTMLElement)) || !isImageEmbed(node) || node.querySelector("a")) continue;
        const img = node.tagName === "IMG" ? (node as HTMLImageElement) : node.querySelector("img");
        const params = parseAlt(node.getAttribute("alt") ?? img?.alt ?? "");
        if (params.float) {
          setFloat(node, { side: params.float, width: floatWidth(params, ctx.settings.floatWidth), radius: ctx.settings.radius }, p);
          ctx.addCleanup(node, () => clearFloat(node));
        } else if (params.center) {
          setCenter(node);
          ctx.addCleanup(node, () => clearCenter(node));
        }
      }
    });
  } catch (e) {
    console.warn("Patchwork: reading-view float failed, leaving default rendering", e);
  }
}
