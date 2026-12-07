import test from "node:test";
import assert from "node:assert/strict";
import { findImageRuns, paragraphQualifies, parseImageLine, planParagraph, standsAlone } from "../src/core/params.ts";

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
    // Plain pictures get the same spacing in both views wherever a gallery forms. (A paragraph with
    // no gallery is left as Obsidian draws it in Reading view, but spaced in Live Preview: PAT-123.)
    if (plan) {
      const spaced = plan.flatMap((p) => (p.kind === "plain" ? p.stacked : []));
      assert.deepEqual(spaced, stacked, kinds.join(","));
    }
  }
});

test("a paragraph qualifies with two or more pictures on separate lines, or when lines can't be told apart", () => {
  assert.equal(paragraphQualifies(0, 0, false, false), false);
  assert.equal(paragraphQualifies(1, 0, true, true), false);
  assert.equal(paragraphQualifies(2, 1, false, false), true);
  assert.equal(paragraphQualifies(3, 2, false, false), true);
  // Two pictures on one line (fewer breaks than gaps) need same-line detection.
  assert.equal(paragraphQualifies(3, 1, false, false), false);
  assert.equal(paragraphQualifies(2, 0, false, false), false);
  assert.equal(paragraphQualifies(2, 0, true, false), true);
  // Under strict line breaks a single newline is a space, so lines can't be told apart.
  assert.equal(paragraphQualifies(2, 0, false, true), true);
});

test("Live Preview agrees: pictures on one line form a gallery only with same-line detection", () => {
  const lines = ["![[a.jpg]] ![[b.jpg]]", "![[c.jpg]]"];
  assert.deepEqual(findImageRuns(lines, false), []);
  assert.equal(paragraphQualifies(3, 1, false, false), false);
  assert.deepEqual(findImageRuns(lines, true).map((r) => r.embeds.length), [3]);
  assert.equal(paragraphQualifies(3, 1, true, false), true);
});
