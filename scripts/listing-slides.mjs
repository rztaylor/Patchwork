#!/usr/bin/env node
// Render the five slides for Patchwork's carousel in the Obsidian community directory.
// Each slide in docs/media/listing/slides.html is drawn by a headless Chromium at 1200 by 800 and
// saved as docs/media/listing/slide-N.png. The slides use the captures in docs/media/listing/captures/.
//
// Usage: node scripts/listing-slides.mjs
// Needs a Chromium-based browser. Set CHROME to its executable, or install Google Chrome, Chromium,
// Brave or Playwright's headless shell (npx playwright install chromium-headless-shell).
// Fonts are the system's, so rebuild on macOS to match the published slides.
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, screenshot } from "./chromium.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "docs", "media", "listing");
const page = pathToFileURL(join(dir, "slides.html")).href;
const SLIDES = 5;
const WIDTH = 1200;
const HEIGHT = 800;
const MAX_BYTES = 5 * 1024 * 1024; // the directory's limit per image

/** Width and height from a PNG's header. */
function pngSize(file) {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

const browser = findBrowser();
for (let n = 1; n <= SLIDES; n++) {
  const out = join(dir, `slide-${n}.png`);
  screenshot(browser, `${page}?slide=${n}`, out, WIDTH, HEIGHT);
  const [w, h] = pngSize(out);
  const bytes = statSync(out).size;
  if (w !== WIDTH || h !== HEIGHT) throw new Error(`slide-${n}.png is ${w} by ${h}, not ${WIDTH} by ${HEIGHT}`);
  if (bytes > MAX_BYTES) throw new Error(`slide-${n}.png is ${bytes} bytes, over the directory's 5 MB limit`);
  console.log(`slide-${n}.png  ${w}x${h}  ${(bytes / 1024 / 1024).toFixed(2)} MB`);
}
console.log(`Rendered with ${browser}`);
