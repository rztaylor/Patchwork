// Settings, Patchwork: every option, with changes applied live to whatever is on screen.
import { App, type ExtraButtonComponent, PluginSettingTab, Setting, type SliderComponent, type ToggleComponent } from "obsidian";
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
    // Each setting has Obsidian's usual reset arrow at the right: it is shown only when the value
    // differs from the default, as in the collage popover.
    const slider = (name: string, desc: string, key: NumberKey) => {
      const [lo, hi, step] = SETTING_RANGES[key];
      const setting = new Setting(containerEl).setName(name).setDesc(desc);
      let sliderEl: SliderComponent | undefined;
      let resetEl: ExtraButtonComponent | undefined;
      const sync = () => resetEl?.extraSettingsEl.toggleClass("pthwk-hidden", this.plugin.settings[key] === DEFAULT_SETTINGS[key]);
      setting.addSlider((sl) => {
        sliderEl = sl;
        sl.setLimits(lo, hi, step).setValue(s[key]).setDynamicTooltip().onChange((v) => {
          this.plugin.updateSettings({ [key]: v } as Partial<PatchworkSettings>);
          sync();
        });
      });
      setting.addExtraButton((b) => {
        resetEl = b;
        b.setIcon("rotate-ccw").setTooltip("Reset to default").onClick(() => {
          this.plugin.updateSettings({ [key]: DEFAULT_SETTINGS[key] } as Partial<PatchworkSettings>);
          sliderEl?.setValue(DEFAULT_SETTINGS[key]);
          sync();
        });
      });
      sync();
    };
    const toggle = (name: string, desc: string, key: BooleanKey) => {
      const setting = new Setting(containerEl).setName(name).setDesc(desc);
      let toggleEl: ToggleComponent | undefined;
      let resetEl: ExtraButtonComponent | undefined;
      const sync = () => resetEl?.extraSettingsEl.toggleClass("pthwk-hidden", this.plugin.settings[key] === DEFAULT_SETTINGS[key]);
      setting.addToggle((t) => {
        toggleEl = t;
        t.setValue(s[key]).onChange((v) => { this.plugin.updateSettings({ [key]: v } as Partial<PatchworkSettings>); sync(); });
      });
      setting.addExtraButton((b) => {
        resetEl = b;
        b.setIcon("rotate-ccw").setTooltip("Reset to default").onClick(() => {
          this.plugin.updateSettings({ [key]: DEFAULT_SETTINGS[key] } as Partial<PatchworkSettings>);
          toggleEl?.setValue(DEFAULT_SETTINGS[key]);
          sync();
        });
      });
      sync();
    };

    heading("Auto-gallery");
    toggle("Lay out consecutive images", "Two or more image lines in a row, with nothing else in the paragraph, become tidy rows that fill the width. A blank line between images keeps them separate.", "enabled");
    toggle("Also images on one line", "Treat several images on the same line (separated by spaces) as a gallery too.", "sameLine");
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
