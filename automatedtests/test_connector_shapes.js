// Tests for where lines start and stop.

import assert from "node:assert/strict";
import { test } from "node:test";

import { shapeConnectors } from "../sourcecode/editor/connector_shapes.js";

const boxes = new Map([
  ["a", { x: 0, y: 0, width: 100, height: 50 }],
  ["b", { x: 300, y: 0, width: 100, height: 50 }],
  ["c", { x: 300, y: 200, width: 100, height: 50 }],
]);

/** Check that a point lies on the outline of a box. */
function isOnEdge({ x, y }, box) {
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  const isInside = x >= box.x - 1e-6 && x <= box.x + box.width + 1e-6
    && y >= box.y - 1e-6 && y <= box.y + box.height + 1e-6;

  return isInside && (near(x, box.x) || near(x, box.x + box.width)
    || near(y, box.y) || near(y, box.y + box.height));
}

test("side by side lines all touch both boxes", () => {
  const lines = ["1", "2", "3"].map((id) => ({ id, from: "a", to: "c" }));
  lines.push({ id: "4", from: "c", to: "a" });

  for (const shape of shapeConnectors(lines, boxes)) {
    assert.ok(isOnEdge(shape.start, boxes.get(shape.connector.from)), shape.path);
    assert.ok(isOnEdge(shape.end, boxes.get(shape.connector.to)), shape.path);
  }
});

test("the line stops at the base of an arrow tip", () => {
  const [plain, one, both] = ["none", undefined, "both"].map(
    (arrow) => shapeConnectors([{ id: "x", from: "a", to: "b", arrow }], boxes)[0].path,
  );

  assert.equal(plain, "M 100 25 L 300 25");
  assert.equal(one, "M 100 25 L 290 25");
  assert.equal(both, "M 110 25 L 290 25");
});
