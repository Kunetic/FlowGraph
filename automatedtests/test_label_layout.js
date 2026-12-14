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
