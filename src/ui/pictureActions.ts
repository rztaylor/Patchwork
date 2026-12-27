// What the UI calls each action on a picture: its item in the picture menu, its command and its choice
// in the Picture dialog. All three read this table, so an action is named here once and its menu and
// command wording cannot drift apart. Not here: which actions apply to a picture (core's `float.ts` and
// `regroup.ts` decide), what each does, and the order each place shows them in.
import type { BlockKind } from "../core/block";
import type { Align } from "../core/float";
import type { MenuAction, PictureAction } from "../core/regroup";
import { kindInfo } from "./blockKinds";

/** Where a picture is: in a gallery or collage, or on its own. */
export type PictureHome = BlockKind | "single";

/** An action's item in the picture menu. */
export interface MenuInfo {
  title: string;
  /** An Obsidian icon id, or one of Patchwork's own (`icons.ts`). */
  icon: string;
}

/** A menu item whose title is worded by where the picture is: "Edit gallery…", "Edit collage…". */
export interface WordedMenuInfo<Home extends PictureHome> {
  title: (home: Home) => string;
  icon: string;
}

/** An action's command. A released id is never changed: hotkeys are saved by it. */
export interface CommandInfo {
  id: string;
  name: string;
}

/** A picture's alignment, with "none" for neither floated nor centred. */
export type AlignValue = Align | "none";

export const alignValue = (align: Align | null | undefined): AlignValue => align ?? "none";

export interface AlignActionInfo {
  menu: MenuInfo;
  command: CommandInfo;
  /** Its button in the Picture dialog's Alignment row, and that button's tooltip. */
  choice: { label: string; title: string };
}

/** In the order the commands are registered, which is how the command palette lists them before a search. */
export const ALIGN_ACTIONS: Record<AlignValue, AlignActionInfo> = {
  left: {
    menu: { title: "Float left", icon: "patchwork-float-left" },
    command: { id: "float-left-at-cursor", name: "Float the picture at the cursor left" },
    choice: { label: "Left", title: "Float left: the text wraps on its right" },
  },
  right: {
    menu: { title: "Float right", icon: "patchwork-float-right" },
    command: { id: "float-right-at-cursor", name: "Float the picture at the cursor right" },
    choice: { label: "Right", title: "Float right: the text wraps on its left" },
  },
  center: {
    menu: { title: "Centre", icon: "patchwork-center" },
    command: { id: "center-at-cursor", name: "Centre the picture at the cursor" },
    choice: { label: "Centre", title: "Centred in the column" },
  },
  none: {
    menu: { title: "Don't float or centre", icon: "patchwork-no-align" },
    command: { id: "float-none-at-cursor", name: "Stop floating or centring the picture at the cursor" },
    choice: { label: "None", title: "In line with the text, as Obsidian shows it" },
  },
};

/** The float widths offered under the alignments. It has no command: the menu shows the choice better. */
export const WIDTH_GROUP: { menu: MenuInfo } = {
  menu: { title: "Width", icon: "move-horizontal" },
};

/**
 * Every regroup action is a command; only core's `MENU_ACTIONS` are in the menu too (moves are done by
 * dragging). `REGROUP_ACTIONS` is in the order the commands are registered, as `ALIGN_ACTIONS` is.
 */
export type RegroupActionInfo<A extends PictureAction> = { command: CommandInfo } & (A extends MenuAction ? { menu: WordedMenuInfo<PictureHome> } : unknown);

export const REGROUP_ACTIONS: { [A in PictureAction]: RegroupActionInfo<A> } = {
  split: {
    // A single picture can only be split from a gallery it shares a line with.
    menu: { title: (home) => `Split ${home === "single" ? "gallery" : kindInfo(home).noun} before this picture`, icon: "scissors" },
    command: { id: "split-at-cursor", name: "Split the gallery or collage before the picture at the cursor" },
  },
  takeOut: {
    command: { id: "take-out-at-cursor", name: "Move the picture at the cursor out of its gallery" },
  },
  moveToStart: {
    command: { id: "move-to-start-at-cursor", name: "Move the picture at the cursor to the start of its gallery" },
  },
  moveToEnd: {
    command: { id: "move-to-end-at-cursor", name: "Move the picture at the cursor to the end of its gallery" },
  },
  joinAbove: {
    menu: { title: (home) => (home === "gallery" ? "Join gallery with the pictures above" : "Join with the pictures above"), icon: "merge" },
    command: { id: "join-above-at-cursor", name: "Join the picture or gallery at the cursor with the pictures above" },
  },
  joinBelow: {
    menu: { title: (home) => (home === "gallery" ? "Join gallery with the pictures below" : "Join with the pictures below"), icon: "merge" },
    command: { id: "join-below-at-cursor", name: "Join the picture or gallery at the cursor with the pictures below" },
  },
  moveUp: {
    command: { id: "move-up-at-cursor", name: "Move the picture at the cursor up" },
  },
  moveDown: {
    command: { id: "move-down-at-cursor", name: "Move the picture at the cursor down" },
  },
};

/** Opening the Picture dialog on a single picture. */
export const EDIT_PICTURE: { menu: MenuInfo; command: CommandInfo } = {
  menu: { title: "Edit picture…", icon: "pencil" },
  command: { id: "edit-picture-at-cursor", name: "Edit the picture at the cursor" },
};

/** Opening the editor dialog on a picture's gallery or collage. */
export const EDIT_BLOCK: { menu: WordedMenuInfo<BlockKind>; command: CommandInfo } = {
  menu: { title: (kind) => `Edit ${kindInfo(kind).noun}…`, icon: "pencil" },
  command: { id: "edit-at-cursor", name: "Edit the gallery or collage at the cursor" },
};

/** Taking a picture out of the note (never its file). Menu only. */
export const REMOVE_FROM_BLOCK: { menu: WordedMenuInfo<BlockKind> } = {
  menu: { title: (kind) => `Remove from ${kindInfo(kind).noun}`, icon: "image-minus" },
};
