import { Notice, Plugin } from "obsidian";
import { describeCalloutDom, galleryField } from "./spike/lpGallery";

export default class PatchworkPlugin extends Plugin {
  async onload() {
    // SPIKE: Live Preview auto-gallery widget.
    this.registerEditorExtension(galleryField(this.app));
    this.addCommand({
      id: "spike-describe-callout-dom",
      name: "Spike: describe collage callout DOM",
      callback: () => {
        const report = describeCalloutDom();
        console.log("[Patchwork spike]\n" + report);
        new Notice(report, 15000);
      },
    });
  }
}
