// Tests for resizing a box by its edges and corners.

import assert from "node:assert/strict";
import { test } from "node:test";

import { resizeBox } from "../sourcecode/editor/box_resize.js";

const box = { x: 100, y: 100, width: 120, height: 48, minWidth: 60, minHeight: 32 };

test("dragging the right and bottom edges grows the box", () => {
  assert.deepEqual(resizeBox(box, "se", 30, 20), { x: 100, y: 100, width: 150, height: 68 });
});

test("dragging the left and top edges keeps the opposite corner", () => {
  assert.deepEqual(resizeBox(box, "nw", -10, -12), { x: 90, y: 88, width: 130, height: 60 });
});

test("an edge only changes its own direction", () => {
  assert.deepEqual(resizeBox(box, "e", 30, 99), { x: 100, y: 100, width: 150, height: 48 });
});

test("a box stops at its minimum size", () => {
  assert.deepEqual(resizeBox(box, "nw", 500, 500), { x: 160, y: 116, width: 60, height: 32 });
  assert.deepEqual(resizeBox(box, "se", -500, -500), { x: 100, y: 100, width: 60, height: 32 });
});
