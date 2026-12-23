// Find a Chromium-based browser and take a screenshot of a page with it, headless.
// Shared by the scripts that render slides: listing-slides.mjs and hero-video.mjs.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Set CHROME to an executable, or install Google Chrome, Chromium, Brave or Playwright's headless shell. */
export function findBrowser() {
  if (process.env.CHROME) return process.env.CHROME;
  const apps = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ];
  const playwright = join(homedir(), "Library", "Caches", "ms-playwright");
  if (existsSync(playwright)) {
    const shells = readdirSync(playwright).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse();
    for (const d of shells) {
      for (const arch of ["mac-arm64", "mac-x64"]) {
        apps.push(join(playwright, d, `chrome-headless-shell-${arch}`, "chrome-headless-shell"));
      }
    }
  }
  const found = apps.find((p) => existsSync(p));
  if (!found) throw new Error("No Chromium-based browser found. Set CHROME to one.");
  return found;
}

/** Save a PNG of `url` as drawn in a window of `width` by `height` CSS pixels, at one device pixel each. */
export function screenshot(browser, url, out, width, height) {
  execFileSync(browser, [
    "--headless",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--allow-file-access-from-files",
    `--window-size=${width},${height}`,
    "--virtual-time-budget=3000",
    `--screenshot=${out}`,
    url,
  ], { stdio: "ignore" });
}
