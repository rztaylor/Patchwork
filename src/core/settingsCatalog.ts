// Every option in Settings, Patchwork, as plain data: its section, name, description and kind of
// control. The settings tab gives it to Obsidian, which draws it and indexes it for the Settings
// search (PAT-95). Kept here so a test can check every setting is listed once.
import { type PatchworkSettings, SETTING_RANGES } from "./settings.ts";

/** The settings with a row in the tab: not the saved version, nor the image list's order, chosen in the editor. */
export type SettingKey = Exclude<keyof PatchworkSettings, "settingsVersion" | "trayOrder">;

interface RowBase {
  key: SettingKey;
  name: string;
  desc: string;
  /** Other words someone might search for. */
  aliases?: string[];
  /** Shown only while this holds; the row is hidden (and left out of search) otherwise. */
  shownWhen?: (s: PatchworkSettings) => boolean;
}
export type SettingRow = RowBase & (
  | { kind: "toggle" | "slider" | "colour" | "frameStyle" | "frameColour" }
  | { kind: "dropdown"; options: Record<string, string> }
  | { kind: "text"; placeholder: string }
);

export interface SettingSection {
  heading: string;
  /** Shown under the heading. */
  desc?: string;
  /** Draw the caption preview at the top of the section. */
  captionPreview?: boolean;
  rows: SettingRow[];
}

const FRAME_DESC = "Drawn just inside each picture's edge, so pictures with similar edges don't run into each other. Takes no space: the layout stays the same.";
const COLOUR_DESC = "Auto follows the theme. Each colour is adjusted for light and dark themes.";
const LIGHTBOX_OFF = " With the lightbox off, Lightbox only shows no captions.";

export const SETTING_SECTIONS: SettingSection[] = [
  {
    heading: "Galleries",
    rows: [
      { key: "enabled", kind: "toggle", name: "Lay out consecutive images", desc: "Two or more image lines in a row, with nothing else in the paragraph, become tidy rows that fill the width. A blank line between images keeps them separate.", aliases: ["gallery", "galleries"] },
      { key: "sameLine", kind: "toggle", name: "Also images on one line", desc: "Images on the same line, with or without spaces between them, join the gallery too. Off: such a line stays as it is and splits the gallery around it." },
      { key: "maxPerRow", kind: "slider", name: "Most images per row", desc: "A row never holds more images than this. Narrow screens use fewer.", aliases: ["columns"] },
      { key: "rowHeight", kind: "slider", name: "Row height", desc: "In pixels. The height rows aim for: each row still fills the width, so its height varies with the pictures' shapes, and none is taller than 1.6 times this. A note can set its own." },
      { key: "gap", kind: "slider", name: "Gallery gap", desc: "Between images, in pixels.", aliases: ["spacing", "gap between images"] },
      { key: "radius", kind: "slider", name: "Gallery corner radius", desc: "In pixels.", aliases: ["rounded corners"] },
      { key: "frame", kind: "frameStyle", name: "Gallery frame", desc: FRAME_DESC, aliases: ["border"] },
      { key: "frameColor", kind: "frameColour", name: "Gallery frame colour", desc: COLOUR_DESC, aliases: ["border colour", "frame color"], shownWhen: (s) => s.frame !== "none" },
      { key: "galleryCaptions", kind: "dropdown", name: "Gallery captions", desc: "Where a picture's caption shows. A note can choose its own with the property patchwork-captions." + LIGHTBOX_OFF, aliases: ["caption placement"], options: { lightbox: "Lightbox only", under: "Underneath the pictures", overlay: "Overlaid on the pictures" } },
    ],
  },
  {
    heading: "Collages",
    rows: [
      { key: "collageGap", kind: "slider", name: "Collage gap", desc: "Between images, in pixels.", aliases: ["spacing", "gap between images"] },
      { key: "collageRadius", kind: "slider", name: "Collage corner radius", desc: "In pixels.", aliases: ["rounded corners"] },
      { key: "collageHeight", kind: "slider", name: "Collage height", desc: "Scales the height of every collage. 1 keeps each collage's own shape; lower is shorter, higher is taller. A single collage can set its own in its settings." },
      { key: "collageFrame", kind: "frameStyle", name: "Collage frame", desc: FRAME_DESC + " A single collage can set its own.", aliases: ["border"] },
      { key: "collageFrameColor", kind: "frameColour", name: "Collage frame colour", desc: COLOUR_DESC, aliases: ["border colour", "frame color"], shownWhen: (s) => s.collageFrame !== "none" },
      { key: "collageCaptions", kind: "dropdown", name: "Collage captions", desc: "Where a picture's caption shows. A single collage can set its own (pw:captions in its header)." + LIGHTBOX_OFF, aliases: ["caption placement"], options: { lightbox: "Lightbox only", overlay: "Overlaid on the pictures" } },
    ],
  },
  {
    heading: "Single pictures",
    rows: [
      { key: "floatWidth", kind: "slider", name: "Default float width", desc: "In percent of the column, for a picture floated with pw:float=left or pw:float=right that has no width of its own (pw:float=right,30). Text wraps beside it while you write, in Reading view and in print.", aliases: ["float", "wrap"] },
      { key: "pictureButton", kind: "toggle", name: "Patchwork button", desc: "In Live Preview, show a Patchwork button in a single picture's hover bar. It opens the picture's menu: float or centre it, set its width, edit it. Off hides the button; the same menu still opens on a right-click.", aliases: ["align", "hover"] },
      { key: "singleCaptions", kind: "dropdown", name: "Single picture captions", desc: "How a single picture's caption shows in the note when the picture asks for it (Show caption in its Picture dialog, or pw:captions). Without that, a single picture's caption stays in its link and is not shown.", aliases: ["caption placement"], options: { under: "Underneath the picture", overlay: "Overlaid on the picture" } },
      { key: "limitHeight", kind: "toggle", name: "Limit the height of single pictures", desc: "A single picture with no size of its own is shown no taller than the maximum height, keeping its shape, so a portrait is not a tall tower. Nothing is written to the note. A size you give a picture (![[photo.jpg|300]]) always wins; galleries, collages and floated pictures are not affected." },
      { key: "maxHeight", kind: "slider", name: "Maximum height", desc: "In pixels.", aliases: ["picture height"], shownWhen: (s) => s.limitHeight },
    ],
  },
  {
    heading: "Lightbox",
    rows: [
      { key: "lightbox", kind: "toggle", name: "Open images in the lightbox", desc: "Click or tap an image in a gallery or collage to see it alone, with next and previous. Off leaves Obsidian's own image behaviour.", aliases: ["viewer", "zoom"] },
    ],
  },
  {
    heading: "Captions",
    rows: [
      { key: "captionFont", kind: "dropdown", name: "Font", desc: "Used for every caption. Interface, Text and Monospace follow the fonts chosen in Obsidian's Appearance settings.", aliases: ["caption font"], options: { interface: "Interface", text: "Text", monospace: "Monospace", custom: "Custom" } },
      { key: "captionFontCustom", kind: "text", name: "Custom font", desc: "Font names installed on this device, separated by commas. The first one available is used.", placeholder: "Georgia, serif", aliases: ["caption font"], shownWhen: (s) => s.captionFont === "custom" },
      { key: "noteCaptionSize", kind: "slider", name: "Size in notes", desc: "Captions over or under pictures in the note, relative to Obsidian's small interface text size.", aliases: ["caption size"] },
      { key: "captionSize", kind: "slider", name: "Size in the lightbox", desc: "Relative to Obsidian's interface text size. 1 is the usual size.", aliases: ["caption size"], shownWhen: (s) => s.lightbox },
    ],
  },
  {
    heading: "Captions over pictures",
    desc: "In the lightbox, and in notes when captions are overlaid. Captions underneath pictures use your theme's text colour.",
    captionPreview: true,
    rows: [
      { key: "captionBackground", kind: "dropdown", name: "Background", desc: "Behind the caption: nothing (the text gets a soft shadow), a pill around the text, or a band across the full width of the picture.", aliases: ["caption background"], options: { none: "None", pill: "Pill", band: "Band" } },
      { key: "captionColor", kind: "colour", name: "Text colour", desc: "", aliases: ["caption colour", "caption color"] },
      { key: "captionBgColor", kind: "colour", name: "Background colour", desc: "", aliases: ["caption background colour", "caption background color"], shownWhen: (s) => s.captionBackground !== "none" },
      { key: "captionBgOpacity", kind: "slider", name: "Background opacity", desc: "In percent. 0 is fully see-through.", aliases: ["caption transparency"], shownWhen: (s) => s.captionBackground !== "none" },
    ],
  },
];

/** The last section: how to turn Patchwork off in one note, and resetting everything. */
export const NOTES_SECTION = {
  heading: "Notes",
  offInNote: { name: "Turn Patchwork off in one note", desc: "Add patchwork: false to the note's properties, or run the command \"Patchwork: Turn on or off in this note\"." },
  reset: { name: "Reset to defaults", desc: "Puts every option above back to its default." },
};

/** The slider range of a numeric setting. */
export const sliderRange = (key: SettingKey): readonly [number, number, number] | undefined =>
  (SETTING_RANGES as Record<string, readonly [number, number, number]>)[key];
