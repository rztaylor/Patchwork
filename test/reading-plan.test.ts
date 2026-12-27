import test from "node:test";
import assert from "node:assert/strict";
import { parseImageLine } from "../src/core/embed.ts";
import { findImageRuns, planParagraph, sharesLine } from "../src/core/galleryRuns.ts";
import { standsAlone } from "../src/core/params.ts";

// Each picture a paragraph can hold: plain, or one that stands alone (pinned, floated or centred).
const KINDS = ["", "|pw:solo", "|pw:float=left", "|pw:float=right,30", "|pw:center"];
const lineOf = (i: number, kind: string) => `![[p${i}.jpg${kind}]]`;

/** Every mix of `n` pictures, each plain or one of the standing-alone kinds (cycled to keep the count small). */
function* mixes(max: number): Generator<string[]> {
  for (let n = 1; n <= max; n++) {
    for (let mask = 0; mask < 1 << n; mask++) {
      yield Array.from({ length: n }, (_, i) => (mask >> i) & 1 ? KINDS[1 + ((i + mask) % (KINDS.length - 1))] : "");
    }
  }
}

const soloOf = (kinds: string[]) =>
  kinds.map((k, i) => standsAlone(parseImageLine(lineOf(i, k))![0].params));

test("pictures that stand alone are read as such from their parameters", () => {
  assert.deepEqual(soloOf(["", "|pw:solo", "|pw:float=left", "|pw:center", "|Caption"]), [false, true, true, true, false]);
});

test("every picture is in exactly one piece, in note order", () => {
  for (const kinds of mixes(8)) {
    const plan = planParagraph(soloOf(kinds));
    if (!plan) continue;
    assert.deepEqual(plan.flatMap((p) => p.items), kinds.map((_, i) => i), kinds.join(","));
    for (const piece of plan) {
      if (piece.kind === "gallery") assert.ok(piece.items.length >= 2, kinds.join(","));
      else assert.deepEqual(piece.stacked, piece.items.slice(1), kinds.join(","));
    }
    // Pieces alternate: two plain pieces never sit side by side (they would be one).
    for (let k = 1; k < plan.length; k++) assert.ok(plan[k].kind === "gallery" || plan[k - 1].kind === "gallery", kinds.join(","));
  }
});

test("a paragraph with no run of two plain pictures is left as drawn", () => {
  assert.equal(planParagraph([]), null);
  assert.equal(planParagraph([false]), null);
  assert.equal(planParagraph([true, true]), null);
  assert.equal(planParagraph([false, true, false]), null);
});

test("mixed paragraphs split around pictures that stand alone", () => {
  assert.deepEqual(planParagraph([false, false]), [{ kind: "gallery", items: [0, 1] }]);
  assert.deepEqual(planParagraph([true, false, false, true, true, false, false, false]), [
    { kind: "plain", items: [0], stacked: [] },
    { kind: "gallery", items: [1, 2] },
    { kind: "plain", items: [3, 4], stacked: [4] },
    { kind: "gallery", items: [5, 6, 7] },
  ]);
  assert.deepEqual(planParagraph([false, false, false, true, false]), [
    { kind: "gallery", items: [0, 1, 2] },
    { kind: "plain", items: [3, 4], stacked: [4] },
  ]);
});

test("Reading view forms the same galleries as Live Preview for the same lines", () => {
  for (const kinds of mixes(8)) {
    const lines = kinds.map((k, i) => lineOf(i, k));
    const stacked: number[] = [];
    const runs = findImageRuns(lines, false, stacked).map((r) => [r.startLine, r.endLine]);
    const plan = planParagraph(soloOf(kinds));
    const galleries = (plan ?? []).filter((p) => p.kind === "gallery").map((p) => [p.items[0], p.items[p.items.length - 1]]);
    assert.deepEqual(galleries, runs, kinds.join(","));
    // Plain pictures get the same spacing in both views: a gallery's where one forms in the paragraph,
    // and none where none does (Reading view leaves that paragraph as Obsidian draws it; PAT-123).
    const spaced = (plan ?? []).flatMap((p) => (p.kind === "plain" ? p.stacked : []));
    assert.deepEqual(spaced, stacked, kinds.join(","));
  }
});

test("pictures sharing a line stand alone only while same-line galleries are off and lines can be told apart", () => {
  // Line breaks before each picture: a, b on line 0; c on line 1.
  assert.deepEqual(sharesLine([0, 0, 1], false, false), [true, true, false]);
  assert.deepEqual(sharesLine([0, 1, 2], false, false), [false, false, false]);
  assert.deepEqual(sharesLine([0, 0, 1], true, false), [false, false, false]);
  // Under strict line breaks a single newline is a space, so lines can't be told apart.
  assert.deepEqual(sharesLine([0, 0, 0], false, true), [false, false, false]);
});

test("Live Preview agrees: a line of several pictures joins the gallery only with same-line on", () => {
  const lines = ["![[a.jpg]] ![[b.jpg]]", "![[c.jpg]]"];
  assert.deepEqual(findImageRuns(lines, true).map((r) => r.embeds.length), [3]);
  // Off: the shared line stays as drawn and the lone c makes no gallery, as in Reading view.
  assert.deepEqual(findImageRuns(lines, false), []);
  assert.equal(planParagraph(sharesLine([0, 0, 1], false, false)), null);
});

test("with same-line off, a line of several pictures splits the gallery instead of cancelling it", () => {
  const lines = ["![[a.jpg]]", "![[b.jpg]]", "![[c.jpg]] ![[d.jpg]]", "![[e.jpg]]", "![[f.jpg]]"];
  const stacked: number[] = [];
  const runs = findImageRuns(lines, false, stacked);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[0, 1], [3, 4]]);
  assert.deepEqual(stacked, []);
  // Reading view: pictures a..f with line breaks before them 0,1,2,2,3,4.
  const plan = planParagraph(sharesLine([0, 1, 2, 2, 3, 4], false, false));
  assert.deepEqual(plan, [
    { kind: "gallery", items: [0, 1] },
    { kind: "plain", items: [2, 3], stacked: [3] },
    { kind: "gallery", items: [4, 5] },
  ]);
});
