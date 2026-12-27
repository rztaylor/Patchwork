import test from "node:test";
import assert from "node:assert/strict";
import { cleanFileName, extensionForMime, isImageFile, isImagePath, mentionsFile, nameForNewImage, pastedImageName } from "../src/core/files.ts";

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

test("mentionsFile finds a name however the link writes it", () => {
  const found = (text: string, name: string) => assert.equal(mentionsFile(text, name), true, `${name} in ${text}`);
  found("Text ![[a b.jpg|Caption]] more", "a b.jpg");
  found("![](images/a%20b.jpg)", "a b.jpg");
  found("![](a&b.jpg)", "a&b.jpg");
  // Accents: as Obsidian writes them (only the space encoded), and all encoded, in either letter case.
  found("![](NEW%20für%20dich%201.jpg)", "NEW für dich 1.jpg");
  found("![](NEW%20f%C3%BCr%20dich%201.jpg)", "NEW für dich 1.jpg");
  found("![](%e5%af%ba%20%F0%9F%8F%AF.jpg)", "寺 🏯.jpg");
  // Composed and decomposed (macOS), plain and encoded.
  found("![[fu\u0308r.jpg]]", "f\u00fcr.jpg");
  found("![[f\u00fcr.jpg]]", "fu\u0308r.jpg");
  found("![](fu%CC%88r.jpg)", "f\u00fcr.jpg");
  // The narrow space in macOS screenshot names, and links ignore case.
  found("![](Shot%2010.00%E2%80%AFPM.jpg)", "Shot 10.00\u202fPM.jpg");
  found("![[NEW.JPG]]", "new.jpg");
  // Brackets, encoded or escaped.
  found("![](a%20%5B1%5D%20%282%29.jpg)", "a [1] (2).jpg");
  found("![](a%20\\[1\\]%20\\(2\\).jpg)", "a [1] (2).jpg");
});

test("mentionsFile copes with a percent sign in the name or the text", () => {
  const found = (text: string, name: string) => assert.equal(mentionsFile(text, name), true, `${name} in ${text}`);
  found("![[100%.jpg]]", "100%.jpg");
  found("![](100%25.jpg)", "100%.jpg");
  found("![[50%20off.jpg]]", "50%20off.jpg");
  found("![](50%2520off.jpg)", "50%20off.jpg");
  found("![](5%25%20%C3%BC.jpg)", "5% ü.jpg");
  // Stray or broken codes around it do not throw or hide it.
  found("100% %zz %C3 %FF%80 %E2%80 ![](a%20b.jpg) %", "a b.jpg");
  assert.equal(mentionsFile("100% %C3 %FF%80", "a.jpg"), false);
  assert.equal(mentionsFile("![[a%C0%80.jpg]]", "a%C1%80.jpg"), false);
});

test("mentionsFile reads a canvas's JSON", () => {
  const canvas = (file: string) => JSON.stringify({ nodes: [{ type: "file", file: `images/${file}` }, { type: "text", text: `See ![](${encodeURI(file)})` }] });
  for (const name of ['the "best" one.jpg', "back\\slash.jpg", "für dich.jpg", "a [1].jpg"]) {
    assert.equal(mentionsFile(canvas(name), name), true, name);
    assert.equal(mentionsFile(canvas("other.jpg"), name), false, name);
  }
  assert.equal(mentionsFile('{"file":"f\\u00fcr\\/dich \\u5BFA.jpg"}', "dich 寺.jpg"), true);
  assert.equal(mentionsFile('{"file":"f\\u00FCr.jpg"}', "für.jpg"), true);
});

test("mentionsFile tells other names apart", () => {
  assert.equal(mentionsFile("![[lanterns.jpg]] ![](lanterns%202.jpg)", "lanterns 1.jpg"), false);
  assert.equal(mentionsFile("![[fur.jpg]]", "für.jpg"), false);
  assert.equal(mentionsFile("", "a.jpg"), false);
});
