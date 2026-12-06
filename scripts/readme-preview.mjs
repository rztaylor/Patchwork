#!/usr/bin/env node
// Copy README.md, the user guide and their images into the test vault, so both can be read in Obsidian
// (whose plugin browser shows the README) before anything is pushed. Writes test-vault/README preview/
// (gitignored). The README's raw.githubusercontent.com image URLs and the guide's relative ../media/
// paths are rewritten to the local copies.
//
// Usage: node scripts/readme-preview.mjs
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "test-vault", "README preview");
const media = /https:\/\/raw\.githubusercontent\.com\/rztaylor\/Patchwork\/[^/]+\/docs\/media\//g;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// Obsidian caches an image by its path and keeps showing the old picture after the file changes,
// even across a reload, so each run copies the images into a newly named folder.
const dir = `media-${Date.now().toString(36)}`;
cpSync(join(root, "docs", "media"), join(out, dir), { recursive: true });

const readme = readFileSync(join(root, "README.md"), "utf8");
// patchwork: false keeps the plugin's own layout out of the preview, as in the plugin browser.
const note = "---\npatchwork: false\n---\n" + readme.replace(media, `${dir}/`);
writeFileSync(join(out, "README.md"), note);

const guide = readFileSync(join(root, "docs", "user", "Guide.md"), "utf8");
writeFileSync(join(out, "Guide.md"), "---\npatchwork: false\n---\n" + guide.replaceAll("../media/", `${dir}/`));
console.log(`Wrote README.md and Guide.md in ${join("test-vault", "README preview")}. Open them in Obsidian in Reading view.`);
