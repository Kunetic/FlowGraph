// Tests for the saved positions of outside nodes.

import assert from "node:assert/strict";
import { test } from "node:test";

import { deleteItems } from "../sourcecode/editor/graph_edits.js";
import { unpackNode } from "../sourcecode/editor/nesting_edits.js";
import { moveOutsideNode } from "../sourcecode/editor/outside_positions.js";

const graph = {
  nodes: [{ id: "a" }, { id: "in", parent: "a" }, { id: "b" }],
  connectors: [],
};
const moved = moveOutsideNode(graph, "a", "b", { x: 1, y: 2, width: 120 });

test("a moved outside node is saved by level", () => {
  assert.deepEqual(moved.outside, { a: { b: { x: 1, y: 2 } } });
  assert.equal(graph.outside, undefined);
});

test("deleting the outside node or the level forgets the position", () => {
  assert.deepEqual(deleteItems(moved, ["b"]).outside, { a: {} });
  assert.deepEqual(deleteItems(moved, ["a"]).outside, {});
});

test("unpacking a level forgets its outside positions", () => {
  const where = { viewPositions: new Map(), nodeBox: { x: 0, y: 0, height: 48 },
    contentPositions: new Map() };

  assert.deepEqual(unpackNode(moved, "a", where).outside, {});
});
