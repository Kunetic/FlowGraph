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

  assert.equal(buildView(sided, "a").connectors[0].fromSide, "top");
  assert.equal(buildView(sided, "a").connectors[0].toSide, undefined);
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

// World model with two automatic lines from the lower left, and a curve from a node below.
const scene = new Map([
  ["world", { x: 500, y: 120, width: 330, height: 190 }],
  ["sim", { x: 50, y: 320, width: 220, height: 50 }],
  ["path", { x: 50, y: 450, width: 180, height: 50 }],
  ["planner", { x: 540, y: 600, width: 290, height: 200 }],
]);
const sceneLines = [
  { id: "sim", from: "sim", to: "world" },
  { id: "path", from: "path", to: "world" },
  { id: "requests", from: "planner", to: "world", fromSide: "left", toSide: "left" },
];

test("automatic ends join the sort on a side with a chosen end", () => {
  const points = findAttachPoints(sceneLines, scene);
  const onLeft = ["sim", "path", "requests"].map((id) => points.get(id).to);

  // The curve comes from lowest, so it arrives lowest and crosses neither line.
  assert.deepEqual(onLeft.map((point) => point.x), [500, 500, 500]);
  assert.ok(onLeft[0].y < onLeft[1].y && onLeft[1].y < onLeft[2].y);
  assert.equal(points.get("sim").from, undefined);
});

test("an automatic line with a spread end is straight, from that spot", () => {
  const shapes = shapeConnectors(sceneLines, scene);
  const sim = shapes.find((shape) => shape.connector.id === "sim");

  assert.match(sim.path, /^M [\d.]+ [\d.]+ L /);
  assert.deepEqual(sim.end, findAttachPoints(sceneLines, scene).get("sim").to);
});

test("a side with only automatic ends is left alone", () => {
  const points = findAttachPoints(sceneLines.slice(0, 2), scene);

  assert.equal(points.size, 0);
});
