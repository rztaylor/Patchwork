#!/usr/bin/env node
// Copy README.md and its images into the test vault, so the README can be read in Obsidian, whose
// plugin browser shows it, before anything is pushed. Writes test-vault/README preview/ (gitignored).
// Image URLs on raw.githubusercontent.com that point at docs/media/ are rewritten to the local copies.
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
cpSync(join(root, "docs", "media"), join(out, "media"), { recursive: true });

const readme = readFileSync(join(root, "README.md"), "utf8");
// patchwork: false keeps the plugin's own layout out of the preview, as in the plugin browser.
const note = "---\npatchwork: false\n---\n" + readme.replace(media, "media/");
writeFileSync(join(out, "README.md"), note);
console.log(`Wrote ${join("test-vault", "README preview", "README.md")}. Open it in Obsidian in Reading view.`);
