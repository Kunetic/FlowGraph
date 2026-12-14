// Tests for the changes you can make to a graph.

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  addConnector, addNode, deleteItem, deleteItems, findItem, moveNode, moveNodes, setEnd,
  setLabel,
} from "../sourcecode/editor/graph_edits.js";
import {
  deleteContents, groupNodes, makeNested, moveIntoNode, moveNodesIntoNode, unpackNode,
} from "../sourcecode/editor/nesting_edits.js";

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

test("a new node gets a free ID, the current level and a position", () => {
  const graph = makeGraph();
  graph.nodes.push({ id: "n1" });

  const added = addNode(graph, { parentId: "a", position: { x: 5, y: 6 }, viewPositions });

  assert.equal(added.id, "n2");
  assert.deepEqual(added.graph.nodes.at(-1), { id: "n2", parent: "a" });
  assert.deepEqual(added.graph.layout.n2, { x: 5, y: 6 });
});

test("a new line can have a node at one end and be free at the other", () => {
  const ends = { parentId: null, from: { nodeId: "a" }, to: { point: { x: 9, y: 8 } } };

  const { graph, id } = addConnector(makeGraph(), ends);

  assert.deepEqual(findItem(graph, id), { id, from: "a", parent: null });
  assert.deepEqual(graph.layout[id], { to: { x: 9, y: 8 } });
});

test("attaching the last free end forgets the level and points", () => {
  const ends = { parentId: "a", from: { nodeId: "a" }, to: { point: { x: 9, y: 8 } } };
  const { graph, id } = addConnector(makeGraph(), ends);

  const attached = setEnd(graph, id, "to", { nodeId: "b" }, "a");

  assert.deepEqual(findItem(attached, id), { id, from: "a", to: "b" });
  assert.equal(Object.hasOwn(attached.layout, id), false);
});

test("freeing one end keeps the other free end where it was shown", () => {
  const graph = makeGraph();
  delete graph.connectors[0].from;

  const freed = setEnd(graph, "c", "to", { point: { x: 1, y: 1 } }, null, { from: { x: 7, y: 7 } });

  assert.deepEqual(freed.layout.c, { from: { x: 7, y: 7 }, to: { x: 1, y: 1 } });
});

test("attaching an end where it already is changes nothing", () => {
  const graph = makeGraph();

  assert.equal(setEnd(graph, "c", "to", { nodeId: "b" }, null), graph);
});

test("deleting a node removes its contents and their lines", () => {
  const graph = makeGraph();
  graph.nodes.push({ id: "inner", parent: "a" }, { id: "deeper", parent: "inner" });
  graph.connectors.push({ id: "d", from: "deeper", to: "b" }, { id: "e", from: "b", to: "b" });
  graph.layout.d = {};

  const result = deleteItem(graph, "a");

  assert.deepEqual(result.nodes.map((node) => node.id), ["b"]);
  assert.deepEqual(result.connectors.map((line) => line.id), ["e"]);
  assert.deepEqual(result.layout, {});
});

test("moving into a node keeps the lines and finds a free spot", () => {
  const graph = makeGraph();
  graph.nodes.push({ id: "inner", parent: "b" });
  graph.layout.inner = { x: 5, y: 10 };

  const result = moveIntoNode(graph, "a", "b", viewPositions);

  assert.equal(findItem(result, "a").parent, "b");
  assert.deepEqual(result.layout.a, { x: 5, y: 118, z: 3 });
  assert.deepEqual(result.connectors, graph.connectors);
});

test("moving out to the top removes the parent", () => {
  const graph = makeGraph();
  graph.nodes[1].parent = "a";

  const result = moveIntoNode(graph, "b", null, new Map());

  assert.deepEqual(findItem(result, "b"), { id: "b" });
});

test("a node cannot move into itself or its own contents", () => {
  const graph = makeGraph();
  graph.nodes[1].parent = "a";

  assert.equal(moveIntoNode(graph, "a", "a", viewPositions), graph);
  assert.equal(moveIntoNode(graph, "a", "b", viewPositions), graph);
});

test("a loose line follows its node to the new level", () => {
  const graph = makeGraph();
  graph.connectors[0] = { id: "c", from: "a", parent: null };
  graph.layout.c = { to: { x: 1, y: 1 } };

  const result = moveIntoNode(graph, "a", "b", viewPositions);

  assert.equal(findItem(result, "c").parent, "b");
  assert.equal(Object.hasOwn(result.layout, "c"), false);
});

test("a node stays nested when its last child leaves or is deleted", () => {
  const graph = makeGraph();
  graph.nodes[1].parent = "a";

  const movedOut = moveIntoNode(graph, "b", null, new Map());
  const deleted = deleteItem(graph, "b");

  assert.equal(findItem(movedOut, "a").nested, true);
  assert.equal(findItem(deleted, "a").nested, true);
});

test("making a node nested twice changes nothing the second time", () => {
  const once = makeNested(makeGraph(), "a");

  assert.equal(findItem(once, "a").nested, true);
  assert.equal(makeNested(once, "a"), once);
});

test("several nodes move and are deleted together", () => {
  const positions = new Map([["a", { x: 11, y: 12 }], ["b", { x: 13, y: 14 }]]);

  const moved = moveNodes(makeGraph(), positions, viewPositions);
  const deleted = deleteItems(moved, ["a", "b"]);

  assert.deepEqual(moved.layout, { a: { x: 11, y: 12, z: 3 }, b: { x: 13, y: 14 } });
  assert.deepEqual(deleted, { ...makeGraph(), nodes: [], connectors: [], layout: {} });
});

test("nodes moved into another keep their arrangement", () => {
  const graph = makeGraph();
  graph.nodes.push({ id: "box" });

  const result = moveNodesIntoNode(graph, ["a", "b"], "box", viewPositions);

  assert.deepEqual(result.layout.a, { x: 0, y: 0, z: 3 });
  assert.deepEqual(result.layout.b, { x: 49, y: 58 });
});

/** A node "a" holding two nodes and a loose line. */
function makeNestedGraph() {
  return {
    version: 1,
    nodes: [{ id: "a", nested: true }, { id: "p", parent: "a" }, { id: "q", parent: "a" }],
    connectors: [{ id: "in", from: "p", to: "q" }, { id: "loose", from: "p", parent: "a" }],
    layout: { a: { x: 100, y: 100 }, loose: { to: { x: 5, y: 7 } } },
  };
}

test("unpacking puts the contents below the node in the same arrangement", () => {
  const where = {
    viewPositions: new Map([["a", { x: 100, y: 100 }]]),
    nodeBox: { x: 100, y: 100, height: 48 },
    contentPositions: new Map([["p", { x: 0, y: 0 }], ["q", { x: 200, y: 10 }]]),
  };

  const result = unpackNode(makeNestedGraph(), "a", where);

  assert.deepEqual(result.nodes, [{ id: "a" }, { id: "p" }, { id: "q" }]);
  assert.deepEqual(result.layout.p, { x: 100, y: 208 });
  assert.deepEqual(result.layout.q, { x: 300, y: 218 });
  assert.deepEqual(findItem(result, "loose"), { id: "loose", from: "p", parent: null });
  assert.deepEqual(result.layout.loose, { to: { x: 105, y: 215 } });
});

test("deleting a sub-graph leaves an ordinary node", () => {
  const result = deleteContents(makeNestedGraph(), "a");

  assert.deepEqual(result.nodes, [{ id: "a" }]);
  assert.deepEqual(result.connectors, []);
  assert.deepEqual(result.layout, { a: { x: 100, y: 100 } });
});

test("grouping puts nodes into a new node where they were", () => {
  const where = { viewId: null, viewPositions };

  const { graph, id } = groupNodes(makeGraph(), ["a", "b"], where);

  assert.deepEqual(findItem(graph, id), { id, nested: true });
  assert.deepEqual(graph.layout[id], { x: 1, y: 2 });
  assert.equal(findItem(graph, "a").parent, id);
  assert.deepEqual(graph.layout.b, { x: 49, y: 58 });
});
