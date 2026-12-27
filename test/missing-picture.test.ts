// The note after Remove or Split on a collage picture that was right-clicked, with other files of the collage
// missing: the picture clicked is the one the note loses or is split at (PAT-254).
import test from "node:test";
import assert from "node:assert/strict";
import { readBlockLines } from "../src/core/block.ts";
import { writtenPicture } from "../src/core/noteLines.ts";
import { applyPictureAction, removeFromBlock } from "../src/core/regroup.ts";
import { readNote } from "./read-note.ts";

const ON = { sameLine: true };
const collage = (...body: string[]) => ["Above.", "", "> [!collage]", ...body.map((l) => `> ${l}`), "", "Below."].join("\n");

/**
 * The note after a menu entry on the picture `clicked`. `page` holds the links of all the page draws in the collage,
 * in order. Obsidian draws a missing file as a box, so it can be there too, though the collage has no cell for it.
 */
function choose(note: string, page: string[], clicked: string, entry: "remove" | "split"): string | null {
  const index = readNote(note);
  const { startLine, endLine } = readBlockLines(index, index.lines.indexOf("> [!collage]"), true)!;
  const at = writtenPicture(index.lines, startLine + 1, endLine, page, page.indexOf(clicked));
  assert.ok(at, `${clicked} is found in the note`);
  const after = entry === "remove" ? removeFromBlock(index, at, ON, () => undefined) : applyPictureAction(index, at, "split", ON);
  return after && after.join("\n");
}

const CASES: { name: string; missing: string[]; files: string[] }[] = [
  { name: "the first file missing", missing: ["gone.jpg"], files: ["gone.jpg", "a.jpg", "b.jpg", "c.jpg"] },
  { name: "a middle file missing", missing: ["gone.jpg"], files: ["a.jpg", "gone.jpg", "b.jpg", "c.jpg"] },
  { name: "several files missing", missing: ["gone.jpg", "lost.jpg"], files: ["gone.jpg", "a.jpg", "lost.jpg", "b.jpg", "c.jpg"] },
  { name: "the same missing file twice", missing: ["gone.jpg"], files: ["gone.jpg", "a.jpg", "gone.jpg", "b.jpg", "c.jpg"] },
  { name: "more than nine pictures, two files missing", missing: ["gone.jpg", "lost.jpg"], files: ["gone.jpg", "a.jpg", "b.jpg", "c.jpg", "d.jpg", "lost.jpg", "e.jpg", "f.jpg", "g.jpg", "h.jpg", "i.jpg", "j.jpg", "k.jpg"] },
];

for (const { name, missing, files } of CASES) {
  const rows = files.map((f) => `![[${f}]]`);
  const shown = files.filter((f) => !missing.includes(f));
  test(`${name}: Remove takes out the picture that was clicked, and nothing else`, () => {
    for (const f of shown) for (const page of [files, shown]) {
      assert.equal(choose(collage(...rows), page, f, "remove"), collage(...rows.filter((r) => r !== `![[${f}]]`)), f);
    }
  });
  test(`${name}: Split starts the second collage at the picture that was clicked`, () => {
    for (const f of shown) for (const page of [files, shown]) {
      const i = files.indexOf(f);
      const parts = collage(...rows.slice(0, i), "@", ...rows.slice(i)).replace("> @\n", "\n> [!collage]\n");
      assert.equal(choose(collage(...rows), page, f, "split"), i === 0 ? null : parts, f);
    }
  });
}

test("a missing file on a line of its own, among markdown links and several pictures on a line", () => {
  const rows = ["![](not%20here.jpg)", "![One](my%20pic.jpg) ![[b.jpg]]", "![[gone.jpg]] ![[c.jpg|Three]]"];
  const page = ["not here.jpg", "my pic.jpg", "b.jpg", "gone.jpg", "c.jpg"];
  const tidy = (s: string | null) => s?.split("\n").map((l) => l.trimEnd().replace(/ +/g, " ")).join("\n");
  assert.equal(tidy(choose(collage(...rows), page, "my pic.jpg", "remove")), collage(rows[0], "![[b.jpg]]", rows[2]));
  assert.equal(tidy(choose(collage(...rows), page, "b.jpg", "remove")), collage(rows[0], "![One](my%20pic.jpg)", rows[2]));
  assert.equal(tidy(choose(collage(...rows), page, "c.jpg", "remove")), collage(rows[0], rows[1], "![[gone.jpg]]"));
});

test("a missing file together with a video, which is drawn but is no picture", () => {
  const rows = ["![[clip.mp4]]", "![[gone.jpg]]", "![[a.jpg]]", "![[b.jpg]]"];
  assert.equal(choose(collage(...rows), ["clip.mp4", "gone.jpg", "a.jpg", "b.jpg"], "a.jpg", "remove"), collage(rows[0], rows[1], rows[3]));
  assert.equal(choose(collage(...rows), ["clip.mp4", "gone.jpg", "a.jpg", "b.jpg"], "b.jpg", "remove"), collage(...rows.slice(0, 3)));
});
