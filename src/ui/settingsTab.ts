// Settings, Patchwork: every option, with changes applied live to whatever is on screen.
import { App, PluginSettingTab, Setting } from "obsidian";
import { DEFAULT_SETTINGS, SETTING_RANGES, type PatchworkSettings } from "../core/settings";
import type PatchworkPlugin from "../main";

type NumberKey = keyof typeof SETTING_RANGES;
type BooleanKey = "enabled" | "sameLine" | "lightbox";

export class PatchworkSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: PatchworkPlugin) { super(app, plugin); }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.plugin.settings;

    const heading = (name: string) => new Setting(containerEl).setName(name).setHeading();
    const slider = (name: string, desc: string, key: NumberKey) =>
      new Setting(containerEl).setName(name).setDesc(desc).addSlider((sl) => {
        const [lo, hi, step] = SETTING_RANGES[key];
        sl.setLimits(lo, hi, step).setValue(s[key]).setDynamicTooltip()
          .onChange((v) => this.plugin.updateSettings({ [key]: v } as Partial<PatchworkSettings>));
      });
    const toggle = (name: string, desc: string, key: BooleanKey) =>
      new Setting(containerEl).setName(name).setDesc(desc).addToggle((t) =>
        t.setValue(s[key]).onChange((v) => this.plugin.updateSettings({ [key]: v } as Partial<PatchworkSettings>)));

    heading("Auto-gallery");
    toggle("Lay out consecutive images", "Two or more image lines in a row, with nothing else in the paragraph, become tidy rows that fill the width. A blank line between images keeps them separate.", "enabled");
    toggle("Also images on one line", "Treat several images on the same line (separated by spaces) as a gallery too.", "sameLine");
    slider("Row height", "Scales the height of every row of images. 1 is the standard height; lower is shorter, higher is taller. Rows always fill the width, so pictures are cropped a little when this is not 1.", "rowHeight");
    slider("Most images per row", "A row never holds more images than this. Narrow screens use fewer.", "maxPerRow");
    slider("Gap between images", "In pixels.", "gap");
    slider("Corner radius", "In pixels.", "radius");

    heading("Collage");
    slider("Gap between images", "In pixels.", "collageGap");
    slider("Corner radius", "In pixels.", "collageRadius");
    slider("Collage height", "Scales the height of every collage. 1 keeps each collage's own shape; lower is shorter, higher is taller. A single collage can set its own in its settings.", "collageHeight");

    heading("Images");
    toggle("Open images in the lightbox", "Click or tap an image in a gallery or collage to see it alone, with next and previous. Off leaves Obsidian's own image behaviour.", "lightbox");

    heading("Notes");
    new Setting(containerEl)
      .setName("Turn Patchwork off in one note")
      .setDesc("Add patchwork: false to the note's properties, or run the command \"Turn Patchwork on or off in this note\".");

    new Setting(containerEl).addButton((b) =>
      b.setButtonText("Reset to defaults").onClick(() => {
        this.plugin.updateSettings({ ...DEFAULT_SETTINGS });
        this.display();
      }));
  }
}
