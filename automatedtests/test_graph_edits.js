// Tests for the changes you can make to a graph.

import assert from "node:assert/strict";
import { test } from "node:test";

import { findItem, moveNode, setLabel } from "../sourcecode/editor/graph_edits.js";

const makeGraph = () => ({
  version: 1,
  nodes: [{ id: "a", label: "A", meta: { note: "keep" } }, { id: "b" }],
  connectors: [{ id: "c", from: "a", to: "b" }],
  layout: { a: { x: 1, y: 2, z: 3 } },
});
const viewPositions = new Map([["a", { x: 1, y: 2 }], ["b", { x: 50, y: 60 }]]);

test("moving pins the other nodes in view and keeps z", () => {
  const moved = moveNode(makeGraph(), "a", { x: 10, y: 20 }, viewPositions);

  assert.deepEqual(moved.layout, { a: { x: 10, y: 20, z: 3 }, b: { x: 50, y: 60 } });
});

test("moving a graph without a layout creates one", () => {
  const graph = makeGraph();
  delete graph.layout;

  const moved = moveNode(graph, "b", { x: 0, y: 0 }, viewPositions);

  assert.deepEqual(moved.layout, { a: { x: 1, y: 2 }, b: { x: 0, y: 0 } });
});

test("edits leave the old graph alone", () => {
  const graph = makeGraph();

  moveNode(graph, "a", { x: 10, y: 20 }, viewPositions);
  setLabel(graph, "a", "New");

  assert.deepEqual(graph, makeGraph());
});

test("labels change on nodes and connectors without losing other fields", () => {
  const graph = setLabel(setLabel(makeGraph(), "a", "New"), "c", "calls");

  assert.deepEqual(graph.nodes[0], { id: "a", label: "New", meta: { note: "keep" } });
  assert.equal(findItem(graph, "c").label, "calls");
});

test("an empty label is removed", () => {
  const graph = setLabel(makeGraph(), "a", "");

  assert.equal(Object.hasOwn(graph.nodes[0], "label"), false);
});

test("setting the same label changes nothing", () => {
  const graph = makeGraph();

  assert.equal(setLabel(graph, "a", "A"), graph);
  assert.equal(setLabel(graph, "b", ""), graph);
  assert.equal(setLabel(graph, "missing", "x"), graph);
});
