import test from "node:test";
import assert from "node:assert/strict";
import { changePicture, cropFrame, focusAt, pictureState, widthChoices } from "../src/core/picture.ts";
import { replaceKeepingLayout } from "../src/core/edit.ts";

test("pictureState reads a plain picture", () => {
  assert.deepEqual(pictureState("![[moon-gate.jpg]]", 40), {
    target: "moon-gate.jpg", caption: "", captionShow: "lightbox", align: null, width: null,
    shape: "", customShape: false, shapeAspect: undefined, focus: { x: 50, y: 50 },
  });
});

test("pictureState reads caption, float, width, shape and focus", () => {
  const s = pictureState("![[a.jpg|The gate|pw:float=right,33|pw:crop=3:4|pw:focus=20,70]]", 40)!;
  assert.equal(s.caption, "The gate");
  assert.equal(s.align, "right");
  assert.equal(s.width, 33);
  assert.equal(s.shape, "3:4");
  assert.equal(s.shapeAspect, 0.75);
  assert.deepEqual(s.focus, { x: 20, y: 70 });
});

test("pictureState: a floated picture without a width has the default; a centred one has none", () => {
  assert.equal(pictureState("![[a.jpg|pw:float=left]]", 40)!.width, 40);
  const c = pictureState("![[a.jpg|pw:center|300]]", 40)!;
  assert.equal(c.align, "center");
  assert.equal(c.width, null);
});

test("pictureState marks a hand-written shape as custom", () => {
  const s = pictureState("![[a.jpg|pw:crop=5:4]]", 40)!;
  assert.equal(s.customShape, true);
  assert.equal(s.shape, "5:4");
});

test("pictureState reads a markdown embed, and nothing for text that is no embed", () => {
  assert.equal(pictureState("![Gate|pw:center](a%20b.jpg)", 40)!.align, "center");
  assert.equal(pictureState("just text", 40), null);
});

test("widthChoices are the presets, plus a width of its own", () => {
  assert.deepEqual(widthChoices(40), [25, 33, 40, 50]);
  assert.deepEqual(widthChoices(30), [25, 30, 33, 40, 50]);
  assert.deepEqual(widthChoices(null), [25, 33, 40, 50]);
});

test("changePicture: caption, keeping the link, size and parameters", () => {
  assert.equal(changePicture("![[a.jpg|pw:center|300]]", { kind: "caption", value: "Dawn" }, 40), "![[a.jpg|Dawn|pw:center|300]]");
  assert.equal(changePicture("![[a.jpg|Dawn|300]]", { kind: "caption", value: null }, 40), "![[a.jpg|300]]");
});

test("changePicture: alignment and width", () => {
  assert.equal(changePicture("![[a.jpg|300]]", { kind: "align", value: "center" }, 40), "![[a.jpg|pw:center|300]]");
  assert.equal(changePicture("![[a.jpg|pw:center]]", { kind: "align", value: "left" }, 40), "![[a.jpg|pw:float=left,40]]");
  assert.equal(changePicture("![[a.jpg|pw:float=left,40]]", { kind: "align", value: null }, 40), "![[a.jpg]]");
  assert.equal(changePicture("![[a.jpg|pw:float=left,40]]", { kind: "width", value: 25 }, 40), "![[a.jpg|pw:float=left,25]]");
});

test("changePicture: shape, and Original removes it", () => {
  assert.equal(changePicture("![[a.jpg|Dawn]]", { kind: "shape", value: "16:9" }, 40), "![[a.jpg|Dawn|pw:crop=16:9]]");
  assert.equal(changePicture("![[a.jpg|pw:crop=16:9]]", { kind: "shape", value: "" }, 40), "![[a.jpg]]");
  assert.equal(changePicture("![[a.jpg|pw:crop=16:9]]", { kind: "shape", value: null }, 40), "![[a.jpg]]");
});

test("changePicture: focus is written, the centre removes it, and the same point changes nothing", () => {
  assert.equal(changePicture("![[a.jpg|pw:crop=1:1]]", { kind: "focus", value: { x: 30.4, y: 61 } }, 40), "![[a.jpg|pw:crop=1:1|pw:focus=30,61]]");
  assert.equal(changePicture("![[a.jpg|pw:focus=30,61]]", { kind: "focus", value: { x: 50, y: 50 } }, 40), "![[a.jpg]]");
  assert.equal(changePicture("![[a.jpg|pw:focus=30,61]]", { kind: "focus", value: { x: 30, y: 61 } }, 40), "![[a.jpg|pw:focus=30,61]]");
  assert.equal(changePicture("![[a.jpg]]", { kind: "focus", value: { x: 50, y: 50 } }, 40), "![[a.jpg]]");
});

test("changePicture: replace keeps the layout, drops caption and focus", () => {
  assert.equal(
    changePicture("![[old.jpg|Dawn|pw:float=right,33|pw:crop=3:4|pw:focus=20,70]]", { kind: "replace", embed: "![[new.jpg]]" }, 40),
    "![[new.jpg|pw:float=right,33|pw:crop=3:4]]",
  );
  assert.equal(replaceKeepingLayout("![[old.jpg|pw:center|pw:caption=12|300]]", "![[new.jpg]]"), "![[new.jpg|pw:center|300]]");
  assert.equal(replaceKeepingLayout("![[old.jpg|Dawn]]", "![](new%20one.jpg)"), "![](new%20one.jpg)");
  assert.equal(replaceKeepingLayout("![[old.jpg|pw:center]]", "![](new.jpg)"), "![pw:center](new.jpg)");
});

test("cropFrame places the shape on the picture around the focus", () => {
  // A 2:1 picture cut square keeps half its width; centred, that half starts a quarter in.
  assert.deepEqual(cropFrame({ x: 50, y: 50 }, 2, 1), { left: 25, top: 0, width: 50, height: 100 });
  // Focus at the far left: the frame stops at the edge.
  assert.deepEqual(cropFrame({ x: 0, y: 50 }, 2, 1), { left: 0, top: 0, width: 50, height: 100 });
  assert.deepEqual(cropFrame({ x: 100, y: 50 }, 2, 1), { left: 50, top: 0, width: 50, height: 100 });
  // A square picture cut 16:9 keeps 56.25% of its height.
  assert.deepEqual(cropFrame({ x: 50, y: 0 }, 1, 16 / 9), { left: 0, top: 0, width: 100, height: 56.25 });
  // The same shape keeps it all.
  assert.deepEqual(cropFrame({ x: 10, y: 90 }, 1.5, 1.5), { left: 0, top: 0, width: 100, height: 100 });
});

test("focusAt turns a press into a point in percent, kept inside the picture", () => {
  assert.deepEqual(focusAt(50, 25, 200, 100), { x: 25, y: 25 });
  assert.deepEqual(focusAt(-10, 130, 200, 100), { x: 0, y: 100 });
  assert.deepEqual(focusAt(10, 10, 0, 0), { x: 50, y: 50 });
});

test("pictureState reads where the caption shows", () => {
  assert.equal(pictureState("![[a.jpg|Dawn|pw:captions=under]]", 40)!.captionShow, "under");
  assert.equal(pictureState("![[a.jpg|Dawn|pw:captions=Overlay]]", 40)!.captionShow, "overlay");
  assert.equal(pictureState("![[a.jpg|Dawn|pw:captions=lightbox]]", 40)!.captionShow, "lightbox");
  assert.equal(pictureState("![[a.jpg|Dawn|pw:captions=sideways]]", 40)!.captionShow, "lightbox");
});

test("changePicture: where the caption shows, and Lightbox only removes the parameter", () => {
  assert.equal(changePicture("![[a.jpg|Dawn|300]]", { kind: "captionShow", value: "under" }, 40), "![[a.jpg|Dawn|pw:captions=under|300]]");
  assert.equal(changePicture("![[a.jpg|Dawn|pw:captions=under]]", { kind: "captionShow", value: "overlay" }, 40), "![[a.jpg|Dawn|pw:captions=overlay]]");
  assert.equal(changePicture("![[a.jpg|Dawn|pw:captions=under]]", { kind: "captionShow", value: "lightbox" }, 40), "![[a.jpg|Dawn]]");
  // Replace keeps where captions show: it is layout, not the old picture's text.
  assert.equal(changePicture("![[a.jpg|Dawn|pw:captions=under]]", { kind: "replace", embed: "![[b.jpg]]" }, 40), "![[b.jpg|pw:captions=under]]");
});

test("changePicture keeps a size last, where Obsidian reads it", () => {
  assert.equal(changePicture("![[a.jpg|pw:center|400]]", { kind: "shape", value: "16:9" }, 40), "![[a.jpg|pw:center|pw:crop=16:9|400]]");
  assert.equal(changePicture("![[a.jpg|pw:crop=1:1|300x200]]", { kind: "focus", value: { x: 20, y: 30 } }, 40), "![[a.jpg|pw:crop=1:1|pw:focus=20,30|300x200]]");
  assert.equal(changePicture("![[a.jpg|pw:captions=overlay|400]]", { kind: "captionShow", value: "under" }, 40), "![[a.jpg|pw:captions=under|400]]");
});
