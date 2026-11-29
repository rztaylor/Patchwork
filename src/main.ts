import { MarkdownRenderChild, MarkdownView, Notice, Plugin } from "obsidian";
import { EditorView } from "@codemirror/view";
import { EditPanelController } from "./ui/editPanel";
import { refFromCollage, requestEdit, setEditHandler } from "./ui/editBridge";
import defaultTemplates from "./templates/default.json";
import { parseTemplateList, type Template } from "./core/templates";
import { attachCollage } from "./collage/render";
import { closeLightbox, handleImageClick } from "./lightbox/lightbox";
import { setDebugSink } from "./debug";
import { InsertCollageModal } from "./ui/insertCollage";
import { describeCalloutDom, galleryField } from "./livePreview/gallery";
import { DEFAULT_GALLERY_SETTINGS, type GallerySettings } from "./gallery/layout";
import { processGalleries } from "./gallery/reading";

export default class PatchworkPlugin extends Plugin {
  settings: GallerySettings = { ...DEFAULT_GALLERY_SETTINGS };

  templates: Template[] = [];

  async onload() {
    // Dev aid: records which build Obsidian actually loaded, and when.
    this.app.vault.adapter.write("debug-loaded.txt", `loaded ${new Date().toISOString()}\nbuild  ${__BUILD__}\n`).catch(() => {});
    const parsed = parseTemplateList(defaultTemplates);
    parsed.errors.forEach((e) => console.warn(`Patchwork: default ${e}`));
    this.templates = parsed.templates;

    // Collage callouts and Reading view galleries share Obsidian's renderer, which also builds
    // Live Preview's callout widgets, so these post-processors cover both views.
    const disabledFor = (frontmatter: unknown) =>
      (frontmatter as Record<string, unknown> | undefined | null)?.patchwork === false;
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (disabledFor(ctx.frontmatter)) return;
      el.querySelectorAll<HTMLElement>('.callout[data-callout^="collage"]').forEach((callout) => {
        const stop = attachCollage(callout, this.templates);
        const child = new MarkdownRenderChild(callout);
        child.onunload = stop;
        ctx.addChild(child);
      });
    });
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (!this.settings.enabled || disabledFor(ctx.frontmatter)) return;
      // Strict line breaks is an Obsidian editor option with no public accessor.
      const strict = !!(this.app.vault as unknown as { getConfig?: (k: string) => unknown }).getConfig?.("strictLineBreaks");
      processGalleries(el, {
        settings: this.settings,
        strictLineBreaks: strict,
        addCleanup: (host, fn) => {
          const child = new MarkdownRenderChild(host);
          child.onunload = fn;
          ctx.addChild(child);
        },
      });
    });
    setDebugSink((msg) => { this.app.vault.adapter.append("debug-log.txt", `${new Date().toISOString()} ${msg}\n`).catch(() => {}); });
    this.register(() => setDebugSink(null));
    // Lightbox: capture phase, so it runs before Obsidian's own in-place image zoom.
    this.registerDomEvent(document, "click", handleImageClick, true);
    this.register(closeLightbox);
    this.registerEditorExtension(galleryField(this.app, () => this.settings));

    // Visual editor: the toolbar asks the bridge for the panel; the update listener keeps an open panel
    // pinned to its block as the note changes.
    const panel = new EditPanelController(this.app, () => this.templates, () => this.settings);
    setEditHandler((ref) => panel.open(ref.view, ref.pos));
    this.registerEditorExtension(EditorView.updateListener.of((u) => panel.onUpdate(u)));
    this.register(() => { setEditHandler(null); panel.close(); });
    // Debug: write the first collage callout's DOM to the vault so it can be inspected.
    this.addCommand({
      id: "insert-collage",
      name: "Insert collage",
      editorCallback: (editor, view) => {
        if (view instanceof MarkdownView) new InsertCollageModal(this.app, this.templates, editor, view).open();
      },
    });
    // Debug: paste a generated PNG into the open Insert collage modal, to exercise the paste path
    // when a real clipboard is not available (automated checks).
    this.addCommand({
      id: "debug-simulate-paste",
      name: "Debug: open Insert collage and simulate pasting an image",
      editorCallback: async (editor, view) => {
        if (!(view instanceof MarkdownView)) return;
        new InsertCollageModal(this.app, this.templates, editor, view).open();
        await new Promise((r) => setTimeout(r, 400));
        const canvas = document.createElement("canvas");
        canvas.width = 320; canvas.height = 200;
        const g = canvas.getContext("2d")!;
        g.fillStyle = "#c0392b"; g.fillRect(0, 0, 320, 200);
        g.fillStyle = "#fff"; g.font = "28px sans-serif"; g.fillText("pasted test", 80, 110);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
        if (!blob) return;
        const dt = new DataTransfer();
        dt.items.add(new File([blob], "image.png", { type: "image/png" }));
        document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      },
    });
    // Debug: open the editor on the first collage, then paste a generated PNG into it.
    this.addCommand({
      id: "debug-editor-simulate-paste",
      name: "Debug: open editor on first collage and simulate pasting an image",
      callback: async () => {
        const callout = document.querySelector<HTMLElement>(".cm-editor .pthwk-collage-callout");
        const ref = callout ? refFromCollage(callout) : null;
        if (!ref) { new Notice("No collage found in an editor"); return; }
        setTimeout(async () => {
          const canvas = document.createElement("canvas");
          canvas.width = 320; canvas.height = 200;
          const g = canvas.getContext("2d")!;
          g.fillStyle = "#8e44ad"; g.fillRect(0, 0, 320, 200);
          g.fillStyle = "#fff"; g.font = "28px sans-serif"; g.fillText("editor paste", 70, 110);
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
          if (!blob) return;
          const dt = new DataTransfer();
          dt.items.add(new File([blob], "image.png", { type: "image/png" }));
          document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
        }, 700);
        requestEdit(ref);
      },
    });
    // Debug: fire a genuine click event on the Nth gallery/collage image, so the lightbox path can
    // be exercised when a real mouse click is not available (automated checks).
    this.addCommand({
      id: "debug-click-first-image",
      name: "Debug: click first gallery or collage image",
      callback: () => {
        const imgs = Array.from(document.querySelectorAll<HTMLImageElement>(".pthwk-gallery img, .pthwk-collage-callout img"));
        const target = imgs.find((i) => i.getBoundingClientRect().height > 0);
        target?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, view: window }));
      },
    });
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
