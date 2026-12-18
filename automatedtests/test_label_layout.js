// Tests for keeping line labels apart.

import assert from "node:assert/strict";
import { test } from "node:test";

import { shapeConnectors } from "../sourcecode/editor/connector_shapes.js";

const boxes = new Map([
  ["a", { x: 0, y: 0, width: 100, height: 50 }],
  ["b", { x: 0, y: 300, width: 100, height: 50 }],
]);

test("labels of lines side by side do not cover each other", () => {
  const lines = ["reads graph", "writes graph", "checks"]
    .map((label, index) => ({ id: `${index}`, from: "a", to: "b", label }));
  const shapes = shapeConnectors(lines, boxes);

  for (const [index, shape] of shapes.entries()) {
    for (const other of shapes.slice(index + 1)) {
      assert.ok(Math.abs(shape.labelY - other.labelY) >= 15, "labels at the same height");
    }
  }
});

test("a single label stays in the middle of its line", () => {
  const [shape] = shapeConnectors([{ id: "x", from: "a", to: "b", label: "uses" }], boxes);

  assert.equal(shape.labelY, (shape.start.y + shape.end.y) / 2);
});

test("a label of several lines keeps the others further away", () => {
  const lines = ["reads\nthe whole\ngraph", "writes"]
    .map((label, index) => ({ id: `${index}`, from: "a", to: "b", label }));
  // A short line, so the first spot tried is close enough to count only for a tall label.
  const near = new Map([...boxes, ["b", { x: 0, y: 200, width: 100, height: 50 }]]);
  const [tall, short] = shapeConnectors(lines, near);

  // Three lines and one line of 15 each, measured from their middles.
  assert.ok(Math.abs(tall.labelY - short.labelY) >= (3 * 15 + 15) / 2);
});
