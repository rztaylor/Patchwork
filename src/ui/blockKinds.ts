// What the UI says and draws for each kind of block: its names, hints, preview and what Convert turns it
// into. Every choice by kind in the dialogs, menus and popover reads this table, so a new kind of block
// is described here once instead of in each place that shows one (PAT-167).
import { setIcon } from "obsidian";
import type { BlockKind } from "../core/block";
import type { DraftNoun } from "../core/draft";
import { pictureIcon } from "./dialogShell";
import type { PanelContext } from "./panelContext";
import type { Block } from "./panelSource";
import { collageSchematic, gallerySchematic, type SlotOptions } from "./schematic";
import { appendTypeIcon } from "./typeIcons";

export interface BlockKindInfo {
  /** Its name in a title: "Collage". */
  title: string;
  /** Its name in a sentence: "collage". */
  noun: string;
  /** The kind Convert turns it into. */
  convertsTo: BlockKind;
  /** The Convert button's tooltip, for a block in the note and for a new one. */
  convertHint: { note: string; draft: string };
  /** The editor's hint under the preview when no image is selected. */
  dragHint: string;
  /** The editor's preview of the block. */
  schematic: (ctx: PanelContext, b: Block, o: SlotOptions) => HTMLElement;
  /** The settings popover's title when its target gives none, and its hint when there is nothing to save to. */
  popoverTitle: string;
  popoverHint: string;
}

export const BLOCK_KINDS: Record<BlockKind, BlockKindInfo> = {
  collage: {
    title: "Collage",
    noun: "collage",
    convertsTo: "gallery",
    convertHint: {
      note: "Turn this collage into an auto-gallery (words in the callout title, if any, are dropped)",
      draft: "Make this a gallery instead",
    },
    dragHint: "Drag one onto another to swap them.",
    schematic: collageSchematic,
    popoverTitle: "Collage",
    popoverHint: "Open the note in Live Preview to change this collage. Settings for every collage are in Plugin settings.",
  },
  gallery: {
    title: "Gallery",
    noun: "gallery",
    convertsTo: "collage",
    convertHint: {
      note: "Turn this gallery into a collage with an automatic layout",
      draft: "Turn this gallery into a collage with an automatic layout",
    },
    dragHint: "Drag one between others to move it.",
    schematic: gallerySchematic,
    popoverTitle: "Galleries",
    popoverHint: "Settings for every gallery are in Plugin settings.",
  },
};

/** The kind's own entry. */
export const kindInfo = (kind: BlockKind): BlockKindInfo => BLOCK_KINDS[kind];

/** The editor dialog's title and icon: the block's kind, or what a draft goes in as while that is not a block (PAT-202). */
export function dialogTitle(noun: DraftNoun): { title: string; icon: { draw: (span: HTMLElement) => void; cls: string } } {
  if (noun === "image") return { title: "Image", icon: { draw: pictureIcon, cls: "is-picture" } };
  if (noun === "images") return { title: "Images", icon: { draw: (span) => setIcon(span, "images"), cls: "is-picture" } };
  return { title: kindInfo(noun).title, icon: { draw: (span) => appendTypeIcon(span, noun), cls: `is-${noun}` } };
}
