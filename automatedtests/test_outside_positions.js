// Tests for the saved positions of outside nodes.

import assert from "node:assert/strict";
import { test } from "node:test";

import { deleteItems } from "../sourcecode/editor/graph_edits.js";
import { unpackNode } from "../sourcecode/editor/nesting_edits.js";
import {
  canLinkHere, linkOutsideNode, moveOutsideNode, unlinkOutsideNodes,
} from "../sourcecode/editor/outside_positions.js";
import { buildView } from "../sourcecode/editor/view_builder.js";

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

test("a linked outside node is shown without lines, and stays linked when moved", () => {
  const linked = linkOutsideNode(graph, "a", "b", { x: 5, y: 6 });
  const movedLink = moveOutsideNode(linked, "a", "b", { x: 7, y: 8 });

  assert.deepEqual(movedLink.outside.a.b, { x: 7, y: 8, link: true });
  assert.deepEqual(buildView(movedLink, "a").stubs.map((stub) => stub.nodeId), ["b"]);
  assert.deepEqual(buildView(graph, "a").stubs, []);
});

test("unlinking keeps the position but no longer shows the box on its own", () => {
  const unlinked = unlinkOutsideNodes(linkOutsideNode(graph, "a", "b", { x: 5, y: 6 }), "a", ["b"]);

  assert.deepEqual(unlinked.outside.a.b, { x: 5, y: 6 });
  assert.deepEqual(buildView(unlinked, "a").stubs, []);
  assert.equal(unlinkOutsideNodes(moved, "a", ["b"]), moved);
});

test("a node can only be linked to a level it is not on or inside of", () => {
  assert.equal(canLinkHere(graph, "a", "b"), true);
  assert.equal(canLinkHere(graph, null, "b"), false);
  assert.equal(canLinkHere(graph, "a", "in"), false);
  assert.equal(canLinkHere(graph, "a", "a"), false);
  assert.equal(canLinkHere(graph, "a", "ghost"), false);
});
