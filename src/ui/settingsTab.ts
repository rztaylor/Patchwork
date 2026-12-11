// Settings, Patchwork: every option, with changes applied live to whatever is on screen.
// The options are listed in core/settingsCatalog. Obsidian 1.13+ draws them from setting definitions,
// so the Settings search finds each one (PAT-95); older versions call display(), which draws the same
// rows by hand.
import { App, type ExtraButtonComponent, PluginSettingTab, Setting, type SettingDefinitionItem } from "obsidian";
import { DEFAULT_SETTINGS, type PatchworkSettings } from "../core/settings";
import { NOTES_SECTION, SETTING_SECTIONS, type SettingRow, type SettingSection, sliderRange } from "../core/settingsCatalog";
import type PatchworkPlugin from "../main";
import { choiceButtons, FRAME_COLOR_CHOICES, FRAME_STYLE_CHOICES, type Choice } from "./choiceField";

export class PatchworkSettingTab extends PluginSettingTab {
  /** Puts a value back into each drawn row's control, for Reset to defaults. */
  private setters = new Map<string, (v: unknown) => void>();
  /** Called after any change, to show or hide the rows that depend on another one. */
  private onChanged = () => {};

  constructor(app: App, private plugin: PatchworkPlugin) { super(app, plugin); }

  /** Obsidian 1.13+: the rows as definitions, which the Settings search indexes. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    // Rows' visibility is re-read from shownWhen; the tab re-evaluates it on refreshDomState.
    this.onChanged = () => this.refreshDomState();
    const s = () => this.plugin.settings;
    const groups: SettingDefinitionItem[] = SETTING_SECTIONS.map((section) => ({
      type: "group" as const,
      heading: section.heading,
      items: [
        ...(section.desc || section.captionPreview ? [{
          name: section.heading,
          searchable: false,
          render: (setting: Setting) => this.sectionIntro(setting.settingEl, section),
        }] : []),
        ...section.rows.map((row) => ({
          name: row.name,
          id: row.key,
          desc: row.desc || undefined,
          aliases: row.aliases,
          ...(row.shownWhen ? { visible: () => row.shownWhen!(s()) } : {}),
          render: (setting: Setting) => this.drawRow(setting, row),
        })),
      ],
    }));
    groups.push({
      type: "group",
      heading: NOTES_SECTION.heading,
      items: [
        { name: NOTES_SECTION.offInNote.name, desc: NOTES_SECTION.offInNote.desc },
        { name: NOTES_SECTION.reset.name, desc: NOTES_SECTION.reset.desc, render: (setting: Setting) => this.resetButton(setting) },
      ],
    });
    return groups;
  }

  /** Obsidian before 1.13: the same rows, drawn by hand. */
  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    this.setters.clear();
    const hideable: { row: SettingRow; setting: Setting }[] = [];
    for (const section of SETTING_SECTIONS) {
      const heading = new Setting(containerEl).setName(section.heading).setHeading();
      if (section.desc) heading.setDesc(section.desc);
      if (section.captionPreview) captionPreview(containerEl);
      for (const row of section.rows) {
        const setting = new Setting(containerEl).setName(row.name).setDesc(row.desc);
        this.drawRow(setting, row);
        if (row.shownWhen) hideable.push({ row, setting });
      }
    }
    this.onChanged = () => {
      for (const { row, setting } of hideable) setting.settingEl.toggleClass("patchwork-hidden", !row.shownWhen!(this.plugin.settings));
    };
    this.onChanged();

    new Setting(containerEl).setName(NOTES_SECTION.heading).setHeading();
    new Setting(containerEl).setName(NOTES_SECTION.offInNote.name).setDesc(NOTES_SECTION.offInNote.desc);
    this.resetButton(new Setting(containerEl));
  }

  /** A section's description and the caption preview, on the declarative tab. */
  private sectionIntro(el: HTMLElement, section: SettingSection): void {
    el.empty();
    el.addClass("patchwork-section-intro");
    if (section.desc) el.createDiv({ cls: "setting-item-description", text: section.desc });
    if (section.captionPreview) captionPreview(el);
  }

  private resetButton(setting: Setting): void {
    setting.addButton((b) => b.setButtonText(NOTES_SECTION.reset.name).onClick(() => {
      this.plugin.updateSettings({ ...DEFAULT_SETTINGS });
      for (const [key, set] of this.setters) set(DEFAULT_SETTINGS[key as keyof PatchworkSettings]);
      this.onChanged();
    }));
  }

  /**
   * One setting's control, and Obsidian's usual reset arrow at the right, shown only when the value
   * differs from the default, as in the collage popover.
   */
  private drawRow(setting: Setting, row: SettingRow): void {
    const key = row.key;
    const s = this.plugin.settings;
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
    const change = (v: unknown) => {
      this.plugin.updateSettings({ [key]: v });
      sync();
      this.onChanged();
    };
    let set: (v: unknown) => void = () => {};

    switch (row.kind) {
      case "slider": {
        const [lo, hi, step] = sliderRange(key)!;
        setting.addSlider((sl) => {
          sl.setLimits(lo, hi, step).setValue(s[key] as number).setDynamicTooltip().onChange(change);
          set = (v) => { sl.setValue(v as number); };
        });
        break;
      }
      case "toggle":
        setting.addToggle((t) => {
          t.setValue(s[key] as boolean).onChange(change);
          set = (v) => { t.setValue(v as boolean); };
        });
        break;
      case "dropdown":
        setting.addDropdown((d) => {
          d.addOptions(row.options).setValue(s[key] as string).onChange(change);
          set = (v) => { d.setValue(v as string); };
        });
        break;
      case "colour":
        setting.addColorPicker((c) => {
          c.setValue(s[key] as string).onChange(change);
          set = (v) => { c.setValue(v as string); };
        });
        break;
      case "text":
        setting.addText((t) => {
          t.setPlaceholder(row.placeholder).setValue(s[key] as string).onChange(change);
          set = (v) => { t.setValue(v as string); };
        });
        break;
      case "frameStyle":
      case "frameColour": {
        // A row of buttons (frame style, frame colour swatches), redrawn on each change to show the choice.
        const list = (row.kind === "frameStyle" ? FRAME_STYLE_CHOICES : FRAME_COLOR_CHOICES) as Choice<string>[];
        const host = setting.controlEl.createDiv({ cls: "patchwork-choices-host" });
        const draw = (v: unknown) => {
          host.empty();
          choiceButtons(host, { label: row.name, choices: list, value: v as string, onPick: (p) => { change(p); draw(p); } });
        };
        draw(s[key]);
        set = draw;
        break;
      }
    }
    this.setters.set(key, (v) => { set(v); sync(); });

    setting.addExtraButton((b) => {
      resetEl = b;
      b.setIcon("rotate-ccw").setTooltip("Reset to default").onClick(() => {
        change(DEFAULT_SETTINGS[key]);
        set(DEFAULT_SETTINGS[key]);
      });
    });
    sync();
  }
}

/** A stand-in picture with a caption, styled by the same variables as the lightbox's. */
function captionPreview(parent: HTMLElement): void {
  const preview = parent.createDiv({ cls: "patchwork-caption-preview", attr: { "aria-hidden": "true" } });
  preview.createDiv({ cls: "patchwork-lb-caption" }).createSpan({ cls: "patchwork-lb-caption-text", text: "Sunset over the dunes at Huacachina" });
}
