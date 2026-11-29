import { Notice, Plugin } from "obsidian";
import { DEFAULT_GALLERY_SETTINGS, describeCalloutDom, galleryField, type GallerySettings } from "./livePreview/gallery";

export default class PatchworkPlugin extends Plugin {
  settings: GallerySettings = { ...DEFAULT_GALLERY_SETTINGS };

  async onload() {
    this.registerEditorExtension(galleryField(this.app, () => this.settings));
    this.addCommand({
      id: "debug-describe-callout-dom",
      name: "Debug: describe collage callout DOM",
      callback: () => {
        const report = describeCalloutDom();
        console.log("[Patchwork]\n" + report);
        new Notice(report, 15000);
      },
    });
  }
}
