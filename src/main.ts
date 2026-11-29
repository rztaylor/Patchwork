import { MarkdownRenderChild, Notice, Plugin } from "obsidian";
import defaultTemplates from "./templates/default.json";
import { parseTemplateList, type Template } from "./core/templates";
import { attachCollage } from "./collage/render";
import { DEFAULT_GALLERY_SETTINGS, describeCalloutDom, galleryField, type GallerySettings } from "./livePreview/gallery";

export default class PatchworkPlugin extends Plugin {
  settings: GallerySettings = { ...DEFAULT_GALLERY_SETTINGS };

  templates: Template[] = [];

  async onload() {
    // Dev aid: records which build Obsidian actually loaded, and when.
    this.app.vault.adapter.write("debug-loaded.txt", `loaded ${new Date().toISOString()}\nbuild  ${__BUILD__}\n`).catch(() => {});
    const parsed = parseTemplateList(defaultTemplates);
    parsed.errors.forEach((e) => console.warn(`Patchwork: default ${e}`));
    this.templates = parsed.templates;

    // Collage callouts: one hook for Reading view; Live Preview renders callouts through the same
    // renderer, so this is expected to cover it too (checked by testing).
    this.registerMarkdownPostProcessor((el, ctx) => {
      el.querySelectorAll<HTMLElement>('.callout[data-callout^="collage"]').forEach((callout) => {
        const stop = attachCollage(callout, this.templates);
        const child = new MarkdownRenderChild(callout);
        child.onunload = stop;
        ctx.addChild(child);
      });
    });
    this.registerEditorExtension(galleryField(this.app, () => this.settings));
    // Debug: write the first collage callout's DOM to the vault so it can be inspected.
    this.addCommand({
      id: "debug-dump-callout-html",
      name: "Debug: dump collage callout HTML",
      callback: async () => {
        const els = Array.from(document.querySelectorAll('.callout[data-callout^="collage"]'));
        const inEditor = !!els[0]?.closest(".cm-editor");
        const html = els.map((el) => el.outerHTML.replace(/src="[^"]+"/g, 'src="..."').replace(/<svg[\s\S]*?<\/svg>/g, "<svg/>")).join("\n\n") || "none found";
        const wrap = els[0]?.parentElement ? `${els[0].parentElement.tagName}.${els[0].parentElement.className}` : "";
        await this.app.vault.adapter.write(`debug-callout-${inEditor ? "livepreview" : "reading"}.html`, `<!-- parent: ${wrap} -->\n${html}`);
        new Notice(`Wrote debug-callout-${inEditor ? "livepreview" : "reading"}.html`);
      },
    });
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
