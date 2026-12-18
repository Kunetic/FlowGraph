// Tests for adding, moving and removing the control points of lines.

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  addControlPoint, findInsertIndex, listControlPoints, moveControlPoint, removeControlPoint,
  shiftControlPoints, straightenLines,
} from "../sourcecode/editor/control_points.js";

const graph = {
  version: 1,
  nodes: [{ id: "a" }, { id: "b" }],
  connectors: [{ id: "c1", from: "a", to: "b" }, { id: "c2", from: "a", parent: null }],
  layout: { c2: { to: { x: 5, y: 5 } } },
};

test("a new point goes between the stops it is nearest to", () => {
  const stops = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];

  assert.equal(findInsertIndex(stops, { x: 50, y: 5 }), 0);
  assert.equal(findInsertIndex(stops, { x: 95, y: 50 }), 1);
  assert.equal(findInsertIndex(stops, { x: 50, y: 98 }), 2);
});

test("points are added in place, moved and removed, on whole pixels", () => {
  const one = addControlPoint(graph, "c1", 0, { x: 10.4, y: 20.6 });
  const two = addControlPoint(one, "c1", 0, { x: 1, y: 2 });
  assert.deepEqual(listControlPoints(two, "c1"), [{ x: 1, y: 2 }, { x: 10, y: 21 }]);

  const moved = moveControlPoint(two, "c1", 1, { x: 30, y: 40 });
  assert.deepEqual(listControlPoints(moved, "c1"), [{ x: 1, y: 2 }, { x: 30, y: 40 }]);

  const removed = removeControlPoint(moved, "c1", 0);
  assert.deepEqual(removed.layout.c1, { via: [{ x: 30, y: 40 }] });
  assert.equal(graph.layout.c1, undefined);
});

test("the last point gone leaves no entry behind, but free ends stay", () => {
  const first = addControlPoint(graph, "c1", 0, { x: 1, y: 1 });
  const added = addControlPoint(first, "c2", 0, { x: 2, y: 2 });
  const straight = straightenLines(added, ["c1", "c2"]);

  assert.equal(Object.hasOwn(straight.layout, "c1"), false);
  assert.deepEqual(straight.layout.c2, { to: { x: 5, y: 5 } });
});

test("points can be moved along with their nodes", () => {
  const added = addControlPoint(graph, "c1", 0, { x: 1, y: 1 });

  const shifted = shiftControlPoints(added, ["c1"], { x: 10, y: -1 });

  assert.deepEqual(shifted.layout.c1.via, [{ x: 11, y: 0 }]);
});
