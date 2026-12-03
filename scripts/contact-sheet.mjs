// Renders every default template as a thumbnail page: docs/dev/specs/template-contact-sheet.html
import { readFileSync, writeFileSync } from "node:fs";

const templates = JSON.parse(readFileSync("src/templates/default.json", "utf8"));
const colors = ["#e76f51","#f4a261","#e9c46a","#2a9d8f","#264653","#8ab17d","#b56576","#6d597a","#355070"];
const byCount = {};
for (const t of templates) (byCount[t.count] ??= []).push(t);

const cell = (t) => {
  const cells = "abcdefghi".slice(0, t.count).split("").map((l, i) =>
    `<div style="grid-area:${l};background:${colors[i]}">${i + 1}</div>`).join("");
  const style = `aspect-ratio:${t.aspect};grid-template-columns:${t.columns};grid-template-rows:${t.rows};grid-template-areas:${t.areas.map((a) => `'${a}'`).join(" ")}`;
  return `<figure><div class="g" style="${style}">${cells}</div><figcaption><b>${t.id}</b> ${t.name}<br><small>aspect ${t.aspect}</small></figcaption></figure>`;
};

const sections = Object.entries(byCount).map(([n, ts]) =>
  `<h2>${n} images <small>(${ts.length} templates)</small></h2><div class="row">${ts.map(cell).join("")}</div>`).join("");

writeFileSync("docs/dev/specs/template-contact-sheet.html", `<!doctype html><meta charset="utf-8"><title>Patchwork templates</title>
<style>
body{font:14px system-ui;margin:24px;background:#fafafa;color:#222}
h1{margin:0 0 4px} h2{margin:28px 0 10px;font-size:16px} h2 small{font-weight:400;color:#777}
.row{display:flex;flex-wrap:wrap;gap:20px}
figure{margin:0;width:200px}
.g{display:grid;gap:4px;width:200px;border-radius:4px;overflow:hidden}
.g div{display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:18px;border-radius:4px}
figcaption{margin-top:6px;line-height:1.3} small{color:#777}
</style>
<h1>Patchwork default templates</h1><p>Generated from src/templates/default.json. Numbers are the source order of the images.</p>${sections}`);
console.log(`wrote docs/dev/specs/template-contact-sheet.html (${templates.length} templates)`);
