// What the editor dialog is doing, and which event may take it where.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dialogStep, openDialog, type DialogEvent, type DialogState } from "../src/core/dialogState.ts";

const run = (s: DialogState, ...events: DialogEvent[]) => events.reduce(dialogStep, s);
const main = (picture: number | null) => ({ name: "main", picture });
const position = (picture: number) => ({ name: "position", picture });
const fresh = openDialog(null);
const positioning = run(fresh, { type: "position", picture: 2 });
const saving = run(openDialog(1), { type: "save" });

test("the dialog opens on the whole block, with the picture it was given selected", () => {
  assert.deepEqual(fresh, { view: main(null), phase: "open", redraw: "none" });
  assert.deepEqual(openDialog(3).view, main(3));
});

test("a tap selects a picture, another one moves the selection, and a second tap on it lets go", () => {
  const one = run(fresh, { type: "tap", picture: 1 });
  assert.deepEqual(one.view, main(1));
  assert.deepEqual(run(one, { type: "tap", picture: 0 }).view, main(0));
  assert.deepEqual(run(one, { type: "tap", picture: 1 }).view, main(null));
});

test("leaving the Position view goes back to the main view with nothing selected", () => {
  assert.deepEqual(positioning.view, position(2));
  assert.deepEqual(run(positioning, { type: "main" }).view, main(null));
});

test("a rewrite says what is selected after it, and a Position view stays open, on the picture named if any", () => {
  assert.deepEqual(run(openDialog(1), { type: "rewrote", picture: null }).view, main(null));
  assert.deepEqual(run(openDialog(1), { type: "rewrote", picture: 2 }).view, main(2));
  assert.deepEqual(run(positioning, { type: "rewrote", picture: 0 }).view, position(0));
  assert.deepEqual(run(positioning, { type: "rewrote", picture: null }).view, position(2));
});

test("the selection and the Position view go with their picture", () => {
  assert.deepEqual(run(openDialog(1), { type: "followed", picture: 2 }), { view: main(2), phase: "open", redraw: "none" });
  assert.deepEqual(run(positioning, { type: "followed", picture: 0 }), { view: position(0), phase: "open", redraw: "none" });
});

test("a picture that cannot be told any more is let go at once, and its Position view closes", () => {
  assert.deepEqual(run(openDialog(1), { type: "followed", picture: null }), { view: main(null), phase: "open", redraw: "now" });
  assert.deepEqual(run(positioning, { type: "followed", picture: null }), { view: main(null), phase: "open", redraw: "now" });
  assert.equal(run(fresh, { type: "followed", picture: null }).redraw, "none"); // nothing was selected, so nothing is lost
});

test("a drawing with fewer pictures lets go of one that is no longer there", () => {
  assert.deepEqual(run(positioning, { type: "drawn", count: 3 }).view, position(2));
  assert.deepEqual(run(positioning, { type: "drawn", count: 2 }).view, main(null));
  assert.deepEqual(run(openDialog(1), { type: "drawn", count: 1 }).view, main(null));
});

test("a redraw that is due at once is not put off by one that may wait, and drawing settles both", () => {
  const may: DialogEvent = { type: "redraw", when: "may-wait" }, now: DialogEvent = { type: "redraw", when: "now" };
  assert.equal(run(fresh, may).redraw, "may-wait");
  assert.equal(run(fresh, may, now).redraw, "now");
  assert.equal(run(fresh, now, may).redraw, "now");
  assert.equal(run(fresh, now, { type: "drawn", count: 0 }).redraw, "none");
});

test("while images are saved nothing is selected, positioned, rewritten, asked or saved again", () => {
  for (const e of [{ type: "tap", picture: 0 }, { type: "position", picture: 0 }, { type: "rewrote", picture: null }, { type: "ask" }, { type: "save" }] as DialogEvent[]) {
    assert.equal(run(saving, e), saving, e.type);
  }
});

test("while images are saved the selection still follows its picture, and the Position view can be left", () => {
  assert.deepEqual(run(saving, { type: "followed", picture: 2 }), { view: main(2), phase: "saving", redraw: "none" });
  assert.deepEqual(run(positioning, { type: "save" }, { type: "main" }), { view: main(null), phase: "saving", redraw: "none" });
  assert.equal(run(saving, { type: "saved" }).phase, "open");
});

test("the question before a draft is thrown away blocks a save, and only its own answer ends it", () => {
  const asking = run(fresh, { type: "ask" });
  assert.equal(asking.phase, "asking");
  assert.equal(run(asking, { type: "save" }), asking);
  assert.equal(run(asking, { type: "saved" }), asking);
  assert.equal(run(asking, { type: "keep" }).phase, "open");
  assert.equal(run(saving, { type: "keep" }), saving);
});

test("the dialog can close from anywhere, and a closed one stays as it was", () => {
  for (const s of [fresh, positioning, saving, run(fresh, { type: "ask" })]) {
    const closed = run(s, { type: "close" });
    assert.equal(closed.phase, "closed");
    for (const e of [{ type: "saved" }, { type: "keep" }, { type: "main" }, { type: "redraw", when: "now" }, { type: "tap", picture: 0 }] as DialogEvent[]) assert.equal(run(closed, e), closed);
  }
});
