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

test("a line with control points is a curve through each of them", () => {
  const via = [{ x: 200, y: 150 }, { x: 250, y: 100 }];
  const [shape] = shapeConnectors([{ id: "x", from: "a", to: "b", arrow: "none", via }], boxes);

  // One curve piece per stretch between the stops, and each piece ends on the next stop.
  const ends = [...shape.path.matchAll(/C [^C]*?, [^C]*?, (\S+) (\S+)/g)]
    .map((match) => ({ x: Number(match[1]), y: Number(match[2]) }));
  assert.deepEqual(ends.slice(0, 2), via);
  assert.equal(ends.length, 3);
});

test("the ends of a line with control points aim at the nearest point", () => {
  const via = [{ x: 50, y: 150 }];
  const [shape] = shapeConnectors([{ id: "x", from: "a", to: "b", via }], boxes);

  // The point is right below a, so the line leaves a through its bottom.
  assert.deepEqual(shape.start, { x: 50, y: 50 });
  assert.ok(isOnEdge(shape.end, boxes.get("b")));
});

test("a chosen side still sets where a line with control points leaves", () => {
  const via = [{ x: 200, y: 150 }];
  const line = { id: "x", from: "a", to: "b", fromSide: "top", arrow: "none", via };
  const [shape] = shapeConnectors([line], boxes);

  assert.equal(shape.start.y, 0);
  // The first bend pulls straight up, out of the top.
  const [, , firstControlY] = shape.path.match(/C (\S+) (\S+),/);
  assert.ok(Number(firstControlY) < 0, shape.path);
});

test("the label of a line with control points is halfway along its real length", () => {
  // A short first stretch and a long second one: halfway is well past the point.
  const via = [{ x: 120, y: 25 }];
  const line = { id: "x", from: "a", to: "c", label: "go", arrow: "none", via };
  const [shape] = shapeConnectors([line], boxes);
  const half = shape.pointAt(0.5);

  assert.deepEqual({ x: shape.labelX, y: shape.labelY }, half);
  assert.ok(Math.hypot(half.x - 120, half.y - 25) > 60, JSON.stringify(half));
});

test("measured along its length, a straight run of points is split evenly", () => {
  const via = [{ x: 150, y: 25 }, { x: 160, y: 25 }];
  const [shape] = shapeConnectors([{ id: "x", from: "a", to: "b", arrow: "none", via }], boxes);

  // From x 100 to x 300 along the middle: a quarter of the way is at x 150.
  assert.ok(Math.abs(shape.pointAt(0.25).x - 150) < 1, JSON.stringify(shape.pointAt(0.25)));
  assert.ok(Math.abs(shape.pointAt(0.5).x - 200) < 1, JSON.stringify(shape.pointAt(0.5)));
});
