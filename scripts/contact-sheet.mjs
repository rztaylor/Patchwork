// Renders the default templates from src/templates/default.json:
// - docs/dev/specs/template-contact-sheet.html, every template on one page, for review;
// - docs/media/layouts-N.svg, one square sheet per image count with each layout's name, for the README.
// Run: node scripts/contact-sheet.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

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

// Each cell's rectangle (fractions of the whole) from the fr tracks and areas.
const tracks = (s) => {
  const fr = s.split(/\s+/).map(parseFloat), sum = fr.reduce((a, b) => a + b, 0);
  const starts = [];
  fr.reduce((at, f) => (starts.push(at), at + f / sum), 0);
  return { starts, sizes: fr.map((f) => f / sum) };
};
const rects = (t) => {
  const cols = tracks(t.columns), rows = tracks(t.rows), grid = t.areas.map((r) => r.trim().split(/\s+/));
  return "abcdefghi".slice(0, t.count).split("").map((l) => {
    let c0 = Infinity, c1 = -1, r0 = Infinity, r1 = -1;
    grid.forEach((row, r) => row.forEach((ch, c) => {
      if (ch === l) { c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
    }));
    return {
      c0, c1, r0, r1, ncols: cols.sizes.length, nrows: rows.sizes.length,
      x: cols.starts[c0], w: cols.starts[c1] + cols.sizes[c1] - cols.starts[c0],
      y: rows.starts[r0], h: rows.starts[r1] + rows.sizes[r1] - rows.starts[r0],
    };
  });
};
const aspectOf = (s) => { const [w, h] = s.split("/").map(Number); return w / h; };
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const r1 = (n) => Math.round(n * 10) / 10;

// A 900 x 900 sheet: a title, then up to 3 x 3 slots of 300 x 280, each a thumbnail and its name.
const SIZE = 900, SLOT_W = 300, SLOT_H = 280, TOP = 70, BOX_W = 250, BOX_H = 165, GAP = 4;
// Long names go on two lines, split at the last space that keeps the first line short.
const wrap = (s, max = 26) => {
  if (s.length <= max) return [s];
  const cut = s.lastIndexOf(" ", max);
  return cut > 0 ? [s.slice(0, cut), s.slice(cut + 1)] : [s];
};
const thumb = (t, ox, oy) => {
  const a = aspectOf(t.aspect);
  const w = Math.min(BOX_W, BOX_H * a), h = w / a;
  const x0 = ox + (SLOT_W - w) / 2, y0 = oy + (BOX_H - h) / 2 + 10;
  const cells = rects(t).map((r, i) => {
    // Inner edges give up half the gap on each side, as CSS grid gaps do.
    const left = r.c0 === 0 ? 0 : GAP / 2, right = r.c1 === r.ncols - 1 ? 0 : GAP / 2;
    const top = r.r0 === 0 ? 0 : GAP / 2, bottom = r.r1 === r.nrows - 1 ? 0 : GAP / 2;
    const cx = x0 + r.x * w + left, cy = y0 + r.y * h + top, cw = r.w * w - left - right, ch = r.h * h - top - bottom;
    return `<rect x="${r1(cx)}" y="${r1(cy)}" width="${r1(cw)}" height="${r1(ch)}" rx="3" fill="${colors[i]}"/>` +
      `<text class="n" x="${r1(cx + cw / 2)}" y="${r1(cy + ch / 2)}">${i + 1}</text>`;
  }).join("");
  const label = `<text class="id" x="${ox + SLOT_W / 2}" y="${oy + BOX_H + 46}">${t.id}</text>` +
    wrap(t.name).map((line, i) => `<text class="name" x="${ox + SLOT_W / 2}" y="${oy + BOX_H + 72 + i * 23}">${esc(line)}</text>`).join("");
  return cells + label;
};

mkdirSync("docs/media", { recursive: true });
for (const [n, ts] of Object.entries(byCount)) {
  const perRow = 3, rowsUsed = Math.ceil(ts.length / perRow);
  const y0 = TOP + (SIZE - TOP - rowsUsed * SLOT_H) / 2;
  const slots = ts.map((t, i) => {
    const row = Math.floor(i / perRow), inRow = Math.min(perRow, ts.length - row * perRow);
    const x0 = (SIZE - inRow * SLOT_W) / 2;
    return thumb(t, x0 + (i % perRow) * SLOT_W, y0 + row * SLOT_H);
  }).join("\n");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}" font-family="system-ui, -apple-system, Segoe UI, sans-serif">
<title>Patchwork collage layouts for ${n} images</title>
<style>
.bg{fill:#fafafa}
text{fill:#222;text-anchor:middle}
.n{fill:#fff;font-size:22px;font-weight:700;dominant-baseline:central}
.id{font-size:24px;font-weight:700}
.name{font-size:20px;fill:#555}
.title{font-size:30px;font-weight:700}
@media (prefers-color-scheme: dark){.bg{fill:#1e1e1e}text{fill:#eee}.name{fill:#bbb}.n{fill:#fff}}
</style>
<rect class="bg" width="${SIZE}" height="${SIZE}" rx="16"/>
<text class="title" x="${SIZE / 2}" y="50">${n} images</text>
${slots}
</svg>
`;
  writeFileSync(`docs/media/layouts-${n}.svg`, svg);
}
console.log(`wrote docs/media/layouts-2.svg to layouts-9.svg`);
