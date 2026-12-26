import test from "node:test";
import assert from "node:assert/strict";
import { cleanFileName, extensionForMime, isImageFile, isImagePath, nameForNewImage, pastedImageName } from "../src/core/files.ts";

const now = new Date(2026, 0, 9, 5, 4, 3); // 9 Jan 2026 05:04:03 local time

test("extensionForMime", () => {
  assert.equal(extensionForMime("image/png"), "png");
  assert.equal(extensionForMime("IMAGE/JPEG"), "jpg");
  assert.equal(extensionForMime("image/svg+xml"), "svg");
  assert.equal(extensionForMime("application/pdf"), null);
});

test("pastedImageName matches Obsidian's pattern, zero padded", () => {
  assert.equal(pastedImageName(now, "png"), "Pasted image 20260109050403.png");
});

test("cleanFileName strips paths and link-breaking characters", () => {
  assert.equal(cleanFileName("C:\\Users\\me\\holiday #1.jpg"), "holiday -1.jpg");
  assert.equal(cleanFileName("a/b/c.png"), "c.png");
  assert.equal(cleanFileName("we[ir]d^name?.jpg"), "we-ir-d-name-.jpg");
  assert.equal(cleanFileName("  spaced   out.png "), "spaced out.png");
});

test("isImageFile: by mime, or by extension when mime is missing", () => {
  assert.equal(isImageFile({ name: "x", type: "image/png" }), true);
  assert.equal(isImageFile({ name: "photo.HEIC", type: "" }), true);
  assert.equal(isImageFile({ name: "notes.txt", type: "text/plain" }), false);
});

test("nameForNewImage: real names are kept, anonymous clipboard images are renamed", () => {
  assert.equal(nameForNewImage({ name: "holiday.jpg", type: "image/jpeg" }, now), "holiday.jpg");
  assert.equal(nameForNewImage({ name: "image.png", type: "image/png" }, now), "Pasted image 20260109050403.png");
  assert.equal(nameForNewImage({ name: "", type: "image/webp" }, now), "Pasted image 20260109050403.webp");
  assert.equal(nameForNewImage({ name: "blob", type: "image/gif" }, now), "Pasted image 20260109050403.gif");
});

test("nameForNewImage: adds an extension from the mime type when the name has none", () => {
  assert.equal(nameForNewImage({ name: "scan", type: "image/jpeg" }, now), "scan.jpg");
});

test("a MIME type in capitals still counts, and a renamed picture's extension is lower case", () => {
  assert.equal(isImageFile({ name: "x", type: "IMAGE/PNG" }), true);
  assert.equal(nameForNewImage({ name: "image.PNG", type: "image/png" }, now), "Pasted image 20260109050403.png");
});

test("isImagePath: by the file's own extension, whatever its folders and name hold", () => {
  assert.equal(isImagePath("photos/a.jpg"), true);
  // these end a link's text, but are ordinary characters in a path
  assert.equal(isImagePath("Trip #1/a.jpg"), true);
  assert.equal(isImagePath("a^b/c.png"), true);
  assert.equal(isImagePath("what?/d.webp"), true);
  assert.equal(isImagePath("holiday #1.jpeg"), true);
  assert.equal(isImagePath("photos/A.JPG"), true);
  assert.equal(isImagePath("photos/my.trip.avif"), true);
  assert.equal(isImagePath("Trip #1/Day 1.md"), false);
  assert.equal(isImagePath("Trip #1/a"), false);
  assert.equal(isImagePath("photos.jpg/notes"), false);
  assert.equal(isImagePath("jpg"), false);
  assert.equal(isImagePath("a.jpg#old"), false);
  assert.equal(isImagePath(""), false);
});

test("a file from disk with # in its name and no MIME type is still an image", () => {
  assert.equal(isImageFile({ name: "holiday #1.heic", type: "" }), true);
  assert.equal(isImageFile({ name: "notes #1.txt", type: "" }), false);
});
