// The editor dialog's picture panel for the selected image of a gallery or collage: which of the panel's
// controls apply to a picture in this block, and what each one writes. The panel itself (picturePanel.ts)
// knows nothing about blocks.
import { setCaptionOnEmbed, setParamOnEmbed } from "../core/edit";
import { canRemove, MIN_IMAGES } from "../core/arrange";
import type { PanelContext } from "./panelContext";
import type { Block } from "./panelSource";
import { picturePanel, type PictureAction } from "./picturePanel";

export interface ImageActionOptions {
  block: Block;
  /** The selected image. */
  index: number;
  /** Open the Position view for it. */
  position: () => void;
  /** The hidden file input behind Replace. */
  replaceInput: HTMLInputElement;
  /** Split the block before it. */
  split: () => void;
  /** Move it out of its gallery. */
  takeOut: () => void;
  remove: () => void;
}

/** Draw the selected image's picture panel into `actions`. */
export function imageActions(actions: HTMLElement, ctx: PanelContext, o: ImageActionOptions): void {
  const { block: b, index: i } = o;
  const params = b.spans[i].embed.params;
  const blockActions: PictureAction[] = [];
  // From the smallest change to the largest: Move out (one picture) before Split here.
  if (b.kind === "gallery" && !ctx.isDraft) {
    blockActions.push({ label: "Move out", title: "Move this image out of the gallery, onto its own line just below it", run: o.takeOut });
  }
  // A new block is inserted as one block, so it is not split.
  if (!ctx.isDraft) {
    blockActions.push({
      label: "Split here",
      title: i < 1 ? "This is the first image, so there is nothing before it to split from" : `Move this image and the ones after it into a new ${b.kind} below this one`,
      run: o.split,
      disabled: i < 1,
    });
  }
  const tooFew = !canRemove(b.spans.length, ctx.isDraft);
  picturePanel(actions, {
    name: `image ${i + 1}`,
    caption: {
      value: params.caption ?? "",
      placeholder: `Caption for image ${i + 1} (shown in the lightbox)`,
      save: (next) => ctx.edit((t) => setCaptionOnEmbed(t, i, next)),
    },
    // A collage's layout sets each cell's shape.
    shape: b.kind === "gallery" ? {
      crop: params.crop,
      title: "Crop this picture to a fixed shape in the gallery. The lightbox still shows all of it.",
      save: (next) => ctx.edit((t) => setParamOnEmbed(t, i, "crop", next)),
    } : undefined,
    // Gallery rows show whole pictures, so only an image given a shape has something to position.
    position: b.kind === "collage" || params.crop ? o.position : undefined,
    replaceInput: o.replaceInput,
    blockActions,
    remove: {
      label: "Remove",
      title: tooFew ? `Needs at least ${MIN_IMAGES} images` : ctx.isDraft ? `Remove from this ${b.kind}` : "Remove from this note (the file stays in your vault)",
      run: o.remove,
      disabled: tooFew,
    },
  });
}
