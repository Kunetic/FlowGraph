// Tests for line ends that attach to a chosen side.

import assert from "node:assert/strict";
import { test } from "node:test";

import { findAttachPoints } from "../sourcecode/editor/attach_points.js";
import { shapeConnectors } from "../sourcecode/editor/connector_shapes.js";
import { setEnd, setSide } from "../sourcecode/editor/graph_edits.js";
import { buildView } from "../sourcecode/editor/view_builder.js";

const boxes = new Map([
  ["a", { x: 0, y: 0, width: 90, height: 60 }],
  ["high", { x: 300, y: 0, width: 90, height: 60 }],
  ["low", { x: 300, y: 300, width: 90, height: 60 }],
]);

test("a single end sits in the middle of its side", () => {
  const points = findAttachPoints([{ id: "1", from: "a", to: "high", fromSide: "left" }], boxes);

  assert.deepEqual(points.get("1").from, { x: 0, y: 30, normal: { x: -1, y: 0 } });
  assert.equal(points.get("1").to, undefined);
});

test("ends on one side are spread, ordered like where they lead", () => {
  const points = findAttachPoints([
    { id: "1", from: "a", to: "low", fromSide: "right" },
    { id: "2", from: "high", to: "a", toSide: "right" },
  ], boxes);

  assert.equal(points.get("2").to.y, 20);
  assert.equal(points.get("1").from.y, 40);
});

test("a line with a side is a curve that starts straight out from it", () => {
  const [shape] = shapeConnectors(
    [{ id: "1", from: "a", to: "high", fromSide: "top", arrow: "none" }], boxes,
  );

  assert.match(shape.path, /^M 45 0 C 45 -\d/);
  assert.deepEqual(shape.start, { x: 45, y: 0 });
});

test("a side is dropped where only a stand-in box is shown, and when detached", () => {
  const graph = {
    nodes: [{ id: "a" }, { id: "in", parent: "a" }, { id: "b" }],
    connectors: [{ id: "1", from: "in", to: "b" }],
  };
  const sided = setSide(setSide(graph, ["1"], "from", "top"), ["1"], "to", "left");

  assert.equal(buildView(sided, null).connectors[0].fromSide, undefined);
  assert.equal(buildView(sided, null).connectors[0].toSide, "left");
  const loose = setEnd(sided, "1", "to", { point: { x: 0, y: 0 } }, null);
  assert.equal(loose.connectors[0].toSide, undefined);
  assert.deepEqual(setSide(sided, ["1"], "from", null).connectors[0],
    { id: "1", from: "in", to: "b", toSide: "left" });
});

test("a line goes around its own node when the other end is behind the side", () => {
  const [shape] = shapeConnectors(
    [{ id: "1", from: "a", to: "high", fromSide: "left", arrow: "none" }], boxes,
  );

  // Two pieces, and the joint passes above or below the node, not through it.
  assert.equal(shape.path.match(/C/g).length, 2);
  assert.ok(shape.labelY < 0 || shape.labelY > 60, shape.path);
});

test("a line from a node to itself has no empty or doubled pieces", () => {
  const sides = ["top", "right", "bottom", "left"];

  for (const [fromSide, toSide] of sides.flatMap((a) => sides.map((b) => [a, b]))) {
    const [{ path }] = shapeConnectors(
      [{ id: "1", from: "a", to: "a", fromSide, toSide, arrow: "none" }], boxes,
    );
    const ends = [path.match(/^M (\S+ \S+)/)[1],
      ...[...path.matchAll(/C [^,]+, [^,]+, (\S+ \S+)/g)].map((match) => match[1])];

    assert.equal(ends.length, fromSide === toSide ? 2 : 3, path);
    assert.equal(new Set(ends).size, ends.length, path);
  }
});
