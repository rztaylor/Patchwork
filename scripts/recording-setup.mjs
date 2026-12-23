// Prepares the test vault for recording the hero video's clips, and resets it between takes.
// See docs/dev/guides/Hero-Video.md.
//
//   node scripts/recording-setup.mjs          prepare, or reset after a take
//   node scripts/recording-setup.mjs --done   reset, and put the vault's own plugin settings back
//
// Prepare: restores the notes in test-vault/Recording from git, removes pictures a take added from
// the device, fills recording/from-device/ with two pictures to add, and switches the vault's
// Patchwork settings to the plugin's defaults (the vault's own are kept in recording/).
// Everything under recording/ is gitignored.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_SETTINGS } from "../src/core/settings.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const vault = join(root, "test-vault");
const settings = join(vault, ".obsidian", "plugins", "patchwork", "data.json");
const out = join(root, "recording");
const backup = join(out, "settings-backup.json");
const fromDevice = join(out, "from-device");
const done = process.argv.includes("--done");

/** The pictures the collage clip adds "from your device": copies of vault images under camera names. */
const DEVICE_PICTURES = { "IMG_2291.jpg": "china-acrobats.jpg", "IMG_2304.jpg": "china-lion-dance.jpg" };

// 1. The notes as git has them (staged or committed).
execFileSync("git", ["checkout", "--", "test-vault/Recording"], { cwd: root });
console.log("Restored test-vault/Recording.");

// 2. Pictures a take copied into the vault (Obsidian adds " 1" and so on to a name already taken).
const stems = Object.keys(DEVICE_PICTURES).map((name) => name.replace(/\.jpg$/, ""));
for (const name of readdirSync(vault)) {
  if (stems.some((stem) => name === `${stem}.jpg` || new RegExp(`^${stem} \\d+\\.jpg$`).test(name))) {
    rmSync(join(vault, name));
    console.log(`Removed test-vault/${name}.`);
  }
}

if (done) {
  if (existsSync(backup)) {
    copyFileSync(backup, settings);
    rmSync(backup);
    console.log("Put the vault's own Patchwork settings back.");
  } else {
    console.log("No settings backup found; the vault's Patchwork settings were left as they are.");
  }
} else {
  // 3. Pictures to add from the device, and the folder the recordings are saved to.
  mkdirSync(fromDevice, { recursive: true });
  mkdirSync(join(out, "takes"), { recursive: true });
  for (const [name, source] of Object.entries(DEVICE_PICTURES)) copyFileSync(join(vault, "images", source), join(fromDevice, name));
  console.log("Filled recording/from-device/.");

  // 4. The plugin's default settings, keeping the vault's own for --done.
  if (existsSync(settings) && !existsSync(backup)) copyFileSync(settings, backup);
  writeFileSync(settings, `${JSON.stringify(DEFAULT_SETTINGS, null, 2)}\n`);
  console.log("Switched the vault to Patchwork's default settings (run with --done to put its own back).");
}
