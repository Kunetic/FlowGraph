// Tests for the automatic layout of nodes.

import assert from "node:assert/strict";
import { test } from "node:test";

import { layoutNodes } from "../sourcecode/editor/auto_layout.js";
import { scoreCrossing, scoreThroughNode } from "../sourcecode/editor/layout_cost.js";
import { findCorner } from "../sourcecode/editor/layout_rings.js";

/** Make boxes of the usual size with these IDs. */
const makeBoxes = (...ids) => ids.map((id) => ({ id, width: 120, height: 48 }));

/** Make lines from pairs such as "ab". */
const makeLines = (...pairs) => pairs.map(([from, to]) => ({ from, to }));

/** Lay out the boxes and give back their center points by ID. */
function findCenters(boxes, lines) {
  const positions = layoutNodes(boxes, lines);

  return new Map(boxes.map((box) => {
    const { x, y } = positions.get(box.id);
    return [box.id, { ...box, x: x + box.width / 2, y: y + box.height / 2 }];
  }));
}

/** Check that no two boxes overlap. */
function assertApart(centers) {
  for (const a of centers.values()) {
    for (const b of [...centers.values()].filter((box) => box.id > a.id)) {
      assert.ok(Math.abs(a.x - b.x) >= a.width || Math.abs(a.y - b.y) >= a.height,
        `${a.id} and ${b.id} overlap`);
    }
  }
}

/** Check that every line points right or down. */
function assertForward(centers, lines) {
  for (const { from, to } of lines) {
    const dx = centers.get(to).x - centers.get(from).x;
    const dy = centers.get(to).y - centers.get(from).y;
    assert.ok(dx > 30 || dy > 30, `${from} to ${to} points backward`);
  }
}

/** Check that lines neither cross nor run through a node. */
function assertClear(centers, pairs) {
  const lines = pairs.map((line) => ({ from: centers.get(line.from), to: centers.get(line.to) }));

  lines.forEach(({ from, to }, index) => {
    for (const node of centers.values()) {
      assert.ok(node === from || node === to || !scoreThroughNode(from, to, node), "through");
    }
    for (const other of lines.slice(index + 1)) {
      assert.ok(!scoreCrossing({ from, to }, other), "crossing");
    }
  });
}

test("a chain is a straight line with even steps", () => {
  const lines = makeLines("ab", "bc", "cd");
  const centers = findCenters(makeBoxes("c", "a", "d", "b"), lines);
  const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => centers.get(id));
  const step = Math.hypot(b.x - a.x, b.y - a.y);

  assertForward(centers, lines);
  assert.ok(new Set([a.x, b.x, c.x, d.x]).size === 1 || new Set([a.y, b.y, c.y, d.y]).size === 1);
  assert.ok(Math.abs(Math.hypot(d.x - c.x, d.y - c.y) - step) < 30);
});

/** How far a run of nodes bends at its worst, in degrees. */
function findWorstBend(centers, ids) {
  const points = ids.map((id) => centers.get(id));
  const bends = points.slice(2).map((end, index) => {
    const [start, middle] = [points[index], points[index + 1]];
    const [ax, ay] = [middle.x - start.x, middle.y - start.y];
    const [bx, by] = [end.x - middle.x, end.y - middle.y];
    return (Math.atan2(Math.abs(ax * by - ay * bx), ax * bx + ay * by) * 180) / Math.PI;
  });

  return Math.max(...bends);
}

test("the run through a branching graph is straight", () => {
  const lines = makeLines("ab", "bc", "cd", "de", "bx", "cy");
  const centers = findCenters(makeBoxes("a", "b", "c", "d", "e", "x", "y"), lines);

  assert.ok(findWorstBend(centers, ["a", "b", "c", "d", "e"]) < 1);
  assertClear(centers, lines);
});

test("branches and diamonds stay clear and point forward", () => {
  const lines = makeLines("ab", "ac", "bd", "cd", "de", "af");
  const centers = findCenters(makeBoxes("a", "b", "c", "d", "e", "f"), lines);

  assertApart(centers);
  assertForward(centers, lines);
  assertClear(centers, lines);
});

test("a shortcut past a node does not run through it", () => {
  const lines = makeLines("ab", "bc", "ac");
  const centers = findCenters(makeBoxes("a", "b", "c"), lines);

  assertForward(centers, lines);
  assertClear(centers, lines);
});

test("a line with only a tail arrow counts the other way", () => {
  const centers = findCenters(makeBoxes("a", "b"), [{ from: "a", to: "b", arrow: "tail" }]);

  assertForward(centers, makeLines("ba"));
});

test("circles, self loops and lines to elsewhere do no harm", () => {
  const centers = findCenters(makeBoxes("a", "b", "c"), makeLines("ab", "bc", "ca", "aa", "ax"));

  assert.equal(centers.size, 3);
  assertApart(centers);
});

test("separate groups and lone nodes do not overlap", () => {
  const boxes = makeBoxes("a", "b", "c", "d", "lone");

  assertApart(findCenters(boxes, makeLines("ab", "cd")));
});

test("the same graph gives the same result", () => {
  const boxes = makeBoxes("a", "b", "c", "d");
  const lines = makeLines("ab", "ac", "cd");

  assert.deepEqual(layoutNodes(boxes, lines), layoutNodes(boxes, lines));
});

test("a way in stands on top, above an even diamond with open angles", () => {
  const boxes = makeBoxes("start", "tests", "server", "editor", "data", "you");
  const lines = [
    ...makeLines(["start", "server"], ["tests", "server"], ["tests", "editor"],
      ["you", "editor"], ["you", "data"]),
    { from: "editor", to: "server", arrow: "both" },
    { from: "server", to: "data", arrow: "both" },
  ];
  const centers = findCenters(boxes, lines);
  const ring = ["server", "editor", "you", "data"].map((id) => centers.get(id));
  const corners = ring.map((node, index) => (
    findCorner(ring.at(index - 1), node, ring[(index + 1) % 4])
  ));

  assert.ok(centers.get("start").y < centers.get("server").y, "the way in is not above");
  assert.ok(corners.every((corner) => Math.abs(corner - 90) < 10), `corners ${corners}`);
  assert.ok(findCorner(centers.get("editor"), centers.get("tests"), centers.get("server")) > 45);
  assertClear(centers, lines);
});
