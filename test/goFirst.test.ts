import test from "node:test";
import assert from "node:assert/strict";
import { goFirst } from "../src/core/goFirst.ts";

class View {
  heard: string[] = [];
  leave(file: string): string { this.heard.push(`leave ${file}`); return `left ${file}`; }
}

test("goFirst: runs before the method, with its arguments, and passes its result on", () => {
  const view = new View();
  goFirst(view, "leave", (file) => { view.heard.push(`first ${file}`); });
  assert.equal(view.leave("a.md"), "left a.md");
  assert.deepEqual(view.heard, ["first a.md", "leave a.md"]);
});

test("goFirst: undone, the object is as it was, also when undone from inside", () => {
  const view = new View();
  const stop = goFirst(view, "leave", () => { stop(); view.heard.push("first"); });
  assert.equal(view.leave("a.md"), "left a.md");
  view.leave("b.md");
  assert.deepEqual(view.heard, ["first", "leave a.md", "leave b.md"]);
  assert.equal(Object.keys(view).includes("leave"), false);
});

test("goFirst: undoing leaves what others put in front, or had there before", () => {
  const view = new View();
  const theirs = () => "theirs";
  view.leave = theirs;
  goFirst(view, "leave", () => {})();
  assert.equal(view.leave, theirs);
  const stop = goFirst(view, "leave", () => {});
  const later = () => "later";
  view.leave = later;
  stop();
  assert.equal(view.leave, later);
});
