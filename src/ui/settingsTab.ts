// Settings, Patchwork: every option, with changes applied live to whatever is on screen.
import { App, type ExtraButtonComponent, PluginSettingTab, Setting } from "obsidian";
import { DEFAULT_SETTINGS, SETTING_RANGES, type PatchworkSettings } from "../core/settings";
import type PatchworkPlugin from "../main";
import { choiceButtons, FRAME_COLOR_CHOICES, FRAME_STYLE_CHOICES, type Choice } from "./choiceField";

type Key = keyof PatchworkSettings;
type NumberKey = keyof typeof SETTING_RANGES;
type BooleanKey = "enabled" | "sameLine" | "lightbox" | "pictureButton" | "limitHeight";
type ColourKey = "captionColor" | "captionBgColor";
type ChoiceKey = "frame" | "frameColor" | "collageFrame" | "collageFrameColor";

export class PatchworkSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: PatchworkPlugin) { super(app, plugin); }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.plugin.settings;

    const heading = (name: string) => new Setting(containerEl).setName(name).setHeading();
    // Settings shown only while another one has a certain value; set once the rows exist.
    let showDependents = () => {};

    // One setting: its control, and Obsidian's usual reset arrow at the right, shown only when the
    // value differs from the default, as in the collage popover. `build` adds the control, wires it
    // to `change`, and returns a function that puts a value back into the control.
    const control = <K extends Key>(
      name: string, desc: string, key: K,
      build: (setting: Setting, change: (v: PatchworkSettings[K]) => void) => (v: PatchworkSettings[K]) => void,
    ): Setting => {
      const setting = new Setting(containerEl).setName(name).setDesc(desc);
      let resetEl: ExtraButtonComponent | undefined;
      // A hidden arrow keeps its place (visibility, not display) but must leave the Tab order: Obsidian's
      // settings move focus themselves and stop at an arrow they cannot focus.
      const sync = () => {
        const el = resetEl?.extraSettingsEl;
        if (!el) return;
        const hide = this.plugin.settings[key] === DEFAULT_SETTINGS[key];
        el.toggleClass("patchwork-hidden", hide);
        el.tabIndex = hide ? -1 : 0;
        if (hide) el.setAttribute("aria-hidden", "true"); else el.removeAttribute("aria-hidden");
      };
      const change = (v: PatchworkSettings[K]) => {
        this.plugin.updateSettings({ [key]: v });
        sync();
        showDependents();
      };
      const set = build(setting, change);
      setting.addExtraButton((b) => {
        resetEl = b;
        b.setIcon("rotate-ccw").setTooltip("Reset to default").onClick(() => {
          change(DEFAULT_SETTINGS[key]);
          set(DEFAULT_SETTINGS[key]);
        });
      });
      sync();
      return setting;
    };

    const slider = (name: string, desc: string, key: NumberKey) => control(name, desc, key, (setting, change) => {
      const [lo, hi, step] = SETTING_RANGES[key];
      let set = (_v: number) => {};
      setting.addSlider((sl) => {
        sl.setLimits(lo, hi, step).setValue(s[key]).setDynamicTooltip().onChange(change);
        set = (v) => { sl.setValue(v); };
      });
      return (v) => set(v);
    });
    const toggle = (name: string, desc: string, key: BooleanKey) => control(name, desc, key, (setting, change) => {
      let set = (_v: boolean) => {};
      setting.addToggle((t) => {
        t.setValue(s[key]).onChange(change);
        set = (v) => { t.setValue(v); };
      });
      return (v) => set(v);
    });
    const dropdown = <K extends "captionFont" | "captionBackground" | "galleryCaptions" | "collageCaptions">(name: string, desc: string, key: K, options: Record<PatchworkSettings[K], string>) =>
      control(name, desc, key, (setting, change) => {
        let set = (_v: string) => {};
        setting.addDropdown((d) => {
          d.addOptions(options).setValue(s[key]).onChange((v) => change(v as PatchworkSettings[K]));
          set = (v) => { d.setValue(v); };
        });
        return (v) => set(v);
      });
    const colour = (name: string, key: ColourKey) => control(name, "", key, (setting, change) => {
      let set = (_v: string) => {};
      setting.addColorPicker((c) => {
        c.setValue(s[key]).onChange(change);
        set = (v) => { c.setValue(v); };
      });
      return (v) => set(v);
    });

    // A row of buttons (frame style, frame colour swatches), redrawn on each change to show the choice.
    const choices = <K extends ChoiceKey>(name: string, desc: string, key: K, list: Choice<PatchworkSettings[K]>[]) =>
      control(name, desc, key, (setting, change) => {
        const host = setting.controlEl.createDiv({ cls: "patchwork-choices-host" });
        const draw = (v: PatchworkSettings[K]) => {
          host.empty();
          choiceButtons(host, { label: name, choices: list, value: v, onPick: (p) => { change(p); draw(p); } });
        };
        draw(s[key]);
        return draw;
      });
    const frameDesc = "Drawn just inside each picture's edge, so pictures with similar edges don't run into each other. Takes no space: the layout stays the same.";
    const colourDesc = "Auto follows the theme. Each colour is adjusted for light and dark themes.";

    const lightboxOff = " With the lightbox off, Lightbox only shows no captions.";

    heading("Galleries");
    toggle("Lay out consecutive images", "Two or more image lines in a row, with nothing else in the paragraph, become tidy rows that fill the width. A blank line between images keeps them separate.", "enabled");
    toggle("Also images on one line", "Images on the same line, with or without spaces between them, join the gallery too. Off: such a line stays as it is and splits the gallery around it.", "sameLine");
    slider("Most images per row", "A row never holds more images than this. Narrow screens use fewer.", "maxPerRow");
    slider("Row height", "In pixels. The height rows aim for: each row still fills the width, so its height varies with the pictures' shapes, and none is taller than 1.6 times this. A note can set its own.", "rowHeight");
    slider("Gap between images", "In pixels.", "gap");
    slider("Corner radius", "In pixels.", "radius");
    choices("Frame", frameDesc, "frame", FRAME_STYLE_CHOICES);
    const frameColour = choices("Frame colour", colourDesc, "frameColor", FRAME_COLOR_CHOICES);
    dropdown("Captions", "Where a picture's caption shows. A note can choose its own with the property patchwork-captions." + lightboxOff, "galleryCaptions",
      { lightbox: "Lightbox only", under: "Underneath the pictures", overlay: "Overlaid on the pictures" });

    heading("Collages");
    slider("Gap between images", "In pixels.", "collageGap");
    slider("Corner radius", "In pixels.", "collageRadius");
    slider("Collage height", "Scales the height of every collage. 1 keeps each collage's own shape; lower is shorter, higher is taller. A single collage can set its own in its settings.", "collageHeight");
    choices("Frame", frameDesc + " A single collage can set its own.", "collageFrame", FRAME_STYLE_CHOICES);
    const collageFrameColour = choices("Frame colour", colourDesc, "collageFrameColor", FRAME_COLOR_CHOICES);
    dropdown("Captions", "Where a picture's caption shows. A single collage can set its own (pw:captions in its header)." + lightboxOff, "collageCaptions",
      { lightbox: "Lightbox only", overlay: "Overlaid on the pictures" });

    heading("Single pictures");
    slider("Default float width", "In percent of the column, for a picture floated with pw:float=left or pw:float=right that has no width of its own (pw:float=right,30). Text wraps beside it in Reading view and in print.", "floatWidth");
    toggle("Patchwork button", "In Live Preview, show a Patchwork button in a single picture's hover bar. It opens the picture's menu: float or centre it, set its width, move it. Off hides the button; the same menu still opens on a right-click.", "pictureButton");
    toggle("Limit the height of single pictures", "A single picture with no size of its own is shown no taller than the maximum height, keeping its shape, so a portrait is not a tall tower. Nothing is written to the note. A size you give a picture (![[photo.jpg|300]]) always wins; galleries, collages and floated pictures are not affected.", "limitHeight");
    const maxHeight = slider("Maximum height", "In pixels.", "maxHeight");

    heading("Lightbox");
    toggle("Open images in the lightbox", "Click or tap an image in a gallery or collage to see it alone, with next and previous. Off leaves Obsidian's own image behaviour.", "lightbox");

    heading("Captions");
    dropdown("Font", "Used for every caption. Interface, Text and Monospace follow the fonts chosen in Obsidian's Appearance settings.", "captionFont",
      { interface: "Interface", text: "Text", monospace: "Monospace", custom: "Custom" });
    const customFont = control("Custom font", "Font names installed on this device, separated by commas. The first one available is used.", "captionFontCustom", (setting, change) => {
      let set = (_v: string) => {};
      setting.addText((t) => {
        t.setPlaceholder("Georgia, serif").setValue(s.captionFontCustom).onChange(change);
        set = (v) => { t.setValue(v); };
      });
      return (v) => set(v);
    });
    slider("Size in notes", "Captions over or under pictures in the note, relative to Obsidian's small interface text size.", "noteCaptionSize");
    const lightboxSize = slider("Size in the lightbox", "Relative to Obsidian's interface text size. 1 is the usual size.", "captionSize");

    heading("Captions over pictures").setDesc("In the lightbox, and in notes when captions are overlaid. Captions underneath pictures use your theme's text colour.");
    // A stand-in picture with a caption, styled by the same variables as the lightbox's.
    const preview = containerEl.createDiv({ cls: "patchwork-caption-preview", attr: { "aria-hidden": "true" } });
    preview.createDiv({ cls: "patchwork-lb-caption" }).createSpan({ cls: "patchwork-lb-caption-text", text: "Sunset over the dunes at Huacachina" });
    dropdown("Background", "Behind the caption: nothing (the text gets a soft shadow), a pill around the text, or a band across the full width of the picture.", "captionBackground",
      { none: "None", pill: "Pill", band: "Band" });
    colour("Text colour", "captionColor");
    const bgColour = colour("Background colour", "captionBgColor");
    const bgOpacity = slider("Background opacity", "In percent. 0 is fully see-through.", "captionBgOpacity");
    showDependents = () => {
      const now = this.plugin.settings;
      maxHeight.settingEl.toggleClass("patchwork-hidden", !now.limitHeight);
      frameColour.settingEl.toggleClass("patchwork-hidden", now.frame === "none");
      collageFrameColour.settingEl.toggleClass("patchwork-hidden", now.collageFrame === "none");
      customFont.settingEl.toggleClass("patchwork-hidden", now.captionFont !== "custom");
      lightboxSize.settingEl.toggleClass("patchwork-hidden", !now.lightbox);
      bgColour.settingEl.toggleClass("patchwork-hidden", now.captionBackground === "none");
      bgOpacity.settingEl.toggleClass("patchwork-hidden", now.captionBackground === "none");
    };
    showDependents();

    heading("Notes");
    new Setting(containerEl)
      .setName("Turn Patchwork off in one note")
      .setDesc("Add patchwork: false to the note's properties, or run the command \"Patchwork: Turn on or off in this note\".");

    new Setting(containerEl).addButton((b) =>
      b.setButtonText("Reset to defaults").onClick(() => {
        this.plugin.updateSettings({ ...DEFAULT_SETTINGS });
        this.display();
      }));
  }
}
