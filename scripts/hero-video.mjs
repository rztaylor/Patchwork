#!/usr/bin/env node
// Build docs/media/hero.webp, the animation at the top of the README, from the screen recordings in
// recording/takes and the title cards in docs/media/hero/cards.html. How the takes are recorded is in
// docs/dev/guides/Hero-Video.md.
//
// Usage: node scripts/hero-video.mjs [--mp4] [--quality 60] [--fps 15] [--method 6]
//   --mp4      also write recording/build/hero.mp4, for stepping through the result
//   --quality  lossy WebP quality, 0 to 100
//   --fps      frames a second while something moves
//   --method   how hard the encoder tries, 0 (fast) to 6 (smallest)
//
// Needs ffmpeg, cwebp and webpmux (brew install ffmpeg webp) and a Chromium-based browser for the cards.
//
// SHOW below is the edit: for each clip, which take, which part of the frame, and which stretches of it
// to keep at what speed. Times are seconds into the take, so a new take needs new times.
//
// An animated WebP can store only what changes between frames. A screen recording is slightly noisy
// even when nothing moves, so each frame is compared with what is on screen: pixels that barely differ
// are left alone, and a frame with nothing else in it only lengthens the frame before. The frames are
// packed here and not by img2webp, which leaves a faint ghost of the old view after a cut between two
// dark screens.
import { execFile, execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { promisify } from "node:util";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, screenshot } from "./chromium.mjs";

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const takes = join(root, "recording", "takes");
const build = join(root, "recording", "build");
const cards = pathToFileURL(join(root, "docs", "media", "hero", "cards.html")).href;
const output = join(root, "docs", "media", "hero.webp");

const WIDTH = 960;
const HEIGHT = 640;
const NOISE = 6; // a channel may differ by this much and still count as unchanged
const MIN_CHANGED = 24; // fewer changed pixels than this is not a new frame
const FRESH = 0.2; // with more of the picture changed than this, the whole frame is stored afresh

const flag = (name) => process.argv.includes(name);
const option = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : process.argv[i + 1];
};
const QUALITY = Number(option("--quality", 60));
const FPS = Number(option("--fps", 15));
const METHOD = Number(option("--method", 6));
const CARD = 1.2; // seconds a title card is shown

// Crops are [width, height, left, top] in the recording's pixels, all 3:2. Cuts are [from, to, speed] and
// may end with the seconds to hold their last frame. A cut one frame long with a hold shows a still, which
// costs far less than the scrolling it stands in for.
const SHOW = [
  { image: "docs/media/listing/slide-1.png", seconds: 2 },

  // Drag to make a gallery. The last drag of the take, a reorder, is left out.
  { card: 1, seconds: CARD },
  {
    take: "Screen Recording 2026-12-23 at 15.13.19.mov",
    crop: [1260, 840, 112, 84],
    cuts: [[4.6, 7.4, 1.3, 0.5], [10.4, 12.2, 1.3, 0.5], [15.6, 17.8, 1.3, 0.5], [20.2, 22.4, 1.3]],
    hold: 1.3,
  },

  // Add a collage. The system's file window (17.6 to 21.3) is kept: it is what "from your device" means.
  // 36 to 40 is left out: a drag there went wrong and put the picture back.
  { card: 2, seconds: CARD },
  {
    take: "Screen Recording 2026-12-23 at 15.23.30.mov",
    crop: [1215, 810, 120, 76],
    cuts: [
      [6.0, 7.3, 1.3], [9.8, 10.5, 1.2, 0.2], [12.4, 15.5, 1.4, 0.3], [16.8, 17.6, 1.2],
      [17.6, 18.5, 2], [18.5, 21.3, 1.3], [21.3, 22.2, 1, 0.6],
      [24.9, 25.6, 1, 0.4], [31.7, 32.6, 1, 0.4], [33.3, 35.5, 1.8, 0.2], [40.0, 41.6, 1.5, 0.4], [54.3, 56.0, 1],
    ],
    hold: 1.3,
  },

  // Crop, align and float. The click that focuses the window (before 2.6) and a scroll down the note and
  // back (14.8 to 18.7) are left out.
  { card: 3, seconds: CARD },
  {
    take: "Screen Recording 2026-12-28 at 12.01.41.mov",
    crop: [1050, 700, 217, 100],
    cuts: [
      [2.6, 4.1, 1.3, 0.2], [5.5, 7.3, 1.3, 0.3], [9.3, 9.9, 1, 0.6], [11.2, 12.1, 1, 0.6], [14.2, 14.8, 1, 0.7],
      [18.7, 19.9, 1.3, 0.2], [20.6, 22.0, 1, 1], [22.9, 24.7, 1.3, 0.2], [25.1, 26.0, 1, 0.5], [26.6, 27.7, 1.5],
    ],
    hold: 1.3,
  },

  // Make it yours
  { card: 4, seconds: CARD },
  {
    take: "Screen Recording 2026-12-23 at 16.04.48.mov",
    crop: [1065, 710, 209, 98],
    cuts: [
      [4.2, 5.4, 1.2], [6.6, 11.5, 2.6, 0.2], [13.1, 15.2, 2, 0.2], [19.6, 20.6, 1, 0.4], [21.5, 22.4, 1, 0.4],
      [24.9, 25.8, 1, 0.4], [27.1, 28.0, 1],
    ],
    hold: 1.3,
  },

  // Lightbox
  { card: 5, seconds: CARD },
  {
    take: "Screen Recording 2026-12-23 at 16.06.02.mov",
    crop: [1408, 938, 23, 13],
    cuts: [
      [3.7, 5.2, 1.2, 0.6], [7.0, 7.8, 1, 0.6], [8.7, 9.5, 1, 0.5], [10.2, 12.0, 1.2, 0.5], [13.8, 14.5, 1, 0.3],
      [16.5, 17.4, 1],
    ],
    hold: 0.7,
  },

  // All plain markdown. Two stills stand in for scrolling through the note with Patchwork off.
  { card: 6, seconds: CARD },
  {
    take: "Screen Recording 2026-12-23 at 16.08.27.mov",
    crop: [1050, 700, 217, 104],
    cuts: [
      [3.2, 5.2, 1.6], [5.2, 6.6, 1, 0.8], [10.8, 11.6, 1, 0.5], [20.0, 21.6, 1.2, 0.7],
      [24.4, 24.46, 1, 0.8], [26.4, 26.46, 1, 0.8], [30.3, 31.2, 1, 0.5], [35.4, 35.46, 1],
    ],
    hold: 1.2,
  },

  { card: 7, seconds: 2.5 },
];

const frameBytes = WIDTH * HEIGHT * 3;

/** Raw RGB frames from ffmpeg, as one buffer. */
function decode(input, filters) {
  return execFileSync("ffmpeg", [
    "-v", "error", ...input,
    "-vf", [...filters, `scale=${WIDTH}:${HEIGHT}:flags=lanczos`].join(","),
    "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
  ], { maxBuffer: 2 ** 31 - 1 });
}

const frames = []; // { file, ms, x, y, blend }: a picture laid over the frames before it
let shown = null; // the pixels on screen after the last frame
let clock = 0; // ms of animation so far, before rounding to whole frames

function sameAsShown(pixels, i) {
  return Math.abs(pixels[i] - shown[i]) <= NOISE &&
    Math.abs(pixels[i + 1] - shown[i + 1]) <= NOISE &&
    Math.abs(pixels[i + 2] - shown[i + 2]) <= NOISE;
}

/**
 * Add a frame lasting `ms`. If little or nothing differs from what is on screen it only lengthens the
 * frame before. If much of the picture differs the whole frame is stored afresh, so nothing of the old
 * view lingers. Otherwise only the changed pixels are stored, in the smallest rectangle that holds them.
 */
function add(pixels, ms) {
  let changed = 0;
  let left = WIDTH, top = HEIGHT, right = -1, bottom = -1;
  if (shown) {
    for (let y = 0, i = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++, i += 3) {
        if (sameAsShown(pixels, i)) continue;
        changed++;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
    if (changed < MIN_CHANGED) {
      frames[frames.length - 1].ms += ms;
      return;
    }
  }
  const name = `f${String(frames.length + 1).padStart(5, "0")}`;
  if (!shown || changed > WIDTH * HEIGHT * FRESH) {
    shown = Buffer.from(pixels);
    writeFileSync(join(build, `${name}.ppm`), Buffer.concat([Buffer.from(`P6\n${WIDTH} ${HEIGHT}\n255\n`), shown]));
    frames.push({ file: `${name}.ppm`, ms, x: 0, y: 0, blend: false });
    return;
  }
  // A frame's corner must be on even coordinates.
  left -= left % 2;
  top -= top % 2;
  const w = right - left + 1;
  const h = bottom - top + 1;
  const rgba = Buffer.alloc(w * h * 4); // unchanged pixels stay clear, and show what is under them
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = ((top + y) * WIDTH + left + x) * 3;
      if (sameAsShown(pixels, i)) continue;
      const o = (y * w + x) * 4;
      rgba[o] = shown[i] = pixels[i];
      rgba[o + 1] = shown[i + 1] = pixels[i + 1];
      rgba[o + 2] = shown[i + 2] = pixels[i + 2];
      rgba[o + 3] = 255;
    }
  }
  const pam = `P7\nWIDTH ${w}\nHEIGHT ${h}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`;
  writeFileSync(join(build, `${name}.pam`), Buffer.concat([Buffer.from(pam), rgba]));
  frames.push({ file: `${name}.pam`, ms, x: left, y: top, blend: true });
}

/** Add every frame in `raw`, one tick of the clock each. */
function addAll(raw) {
  for (let at = 0; at + frameBytes <= raw.length; at += frameBytes) {
    const before = Math.round(clock);
    clock += 1000 / FPS;
    add(raw.subarray(at, at + frameBytes), Math.round(clock) - before);
    if (previews) previews.push({ pixels: Buffer.from(shown), at: before });
  }
}

function hold(seconds) {
  const before = Math.round(clock);
  clock += seconds * 1000;
  frames[frames.length - 1].ms += Math.round(clock) - before;
}

const previews = flag("--mp4") ? [] : null; // what is on screen at each tick, for the preview video

rmSync(build, { recursive: true, force: true });
mkdirSync(build, { recursive: true });
const browser = findBrowser();

for (const part of SHOW) {
  const from = Math.round(clock);
  if (part.take) {
    const file = join(takes, part.take);
    if (!existsSync(file)) throw new Error(`Missing take: ${file}`);
    const [w, h, x, y] = part.crop;
    shown = null; // a new scene: carry nothing over from the card before it
    for (const [start, end, speed, still] of part.cuts) {
      addAll(decode(
        ["-ss", String(start), "-t", String(end - start), "-i", file],
        [`crop=${w}:${h}:${x}:${y}`, `setpts=(PTS-STARTPTS)/${speed}`, `fps=${FPS}`],
      ));
      hold(still ?? 0);
    }
    hold(part.hold ?? 0);
  } else {
    let image = part.image && join(root, part.image);
    if (part.card) {
      image = join(build, `card-${part.card}.png`);
      screenshot(browser, `${cards}?card=${part.card}`, image, WIDTH, HEIGHT);
    }
    shown = null; // a card is always a frame of its own
    add(Buffer.from(decode(["-i", image], []).subarray(0, frameBytes)), 0);
    if (previews) previews.push({ pixels: Buffer.from(shown), at: Math.round(clock) });
    hold(part.seconds);
  }
  const name = part.take ? part.take.replace(/^Screen Recording /, "") : part.card ? `card ${part.card}` : part.image;
  console.log(`${((Math.round(clock) - from) / 1000).toFixed(1).padStart(5)} s  ${name}`);
}

// Each frame becomes a WebP of its own, several at a time, and webpmux joins them into the animation.
const cores = Math.max(1, availableParallelism() - 1);
let next = 0;
await Promise.all(Array.from({ length: cores }, async () => {
  while (next < frames.length) {
    const f = frames[next++];
    f.webp = f.file.replace(/\.p[pa]m$/, ".webp");
    await run("cwebp", ["-quiet", "-q", String(QUALITY), "-m", String(METHOD), "-sharp_yuv", f.file, "-o", f.webp], { cwd: build });
  }
}));
const mux = [];
for (const f of frames) mux.push("-frame", f.webp, `+${f.ms}+${f.x}+${f.y}+0${f.blend ? "+b" : "-b"}`);
mux.push("-loop", "0", "-bgcolor", "255,5,5,6", "-o", output);
writeFileSync(join(build, "frames.txt"), mux.join("\n") + "\n");
execFileSync("webpmux", ["frames.txt"], { cwd: build, stdio: ["ignore", "ignore", "inherit"] });

if (previews) {
  // The frames as stored, before WebP compression: enough to check the cuts and the timing.
  const end = Math.round(clock);
  const tick = 1000 / FPS;
  const ffmpeg = spawn("ffmpeg", [
    "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${WIDTH}x${HEIGHT}`, "-r", String(FPS), "-i", "-",
    "-pix_fmt", "yuv420p", "-crf", "18", join(build, "hero.mp4"),
  ], { stdio: ["pipe", "ignore", "inherit"] });
  let p = 0;
  for (let t = 0; t < end; t += tick) {
    while (p + 1 < previews.length && previews[p + 1].at <= t) p++;
    if (!ffmpeg.stdin.write(previews[p].pixels)) await once(ffmpeg.stdin, "drain");
  }
  ffmpeg.stdin.end();
  await once(ffmpeg, "close");
}

const seconds = Math.round(clock) / 1000;
const megabytes = statSync(output).size / 1024 / 1024;
console.log(`${seconds.toFixed(1)} s in ${frames.length} frames, ${megabytes.toFixed(2)} MB: ${output}`);
