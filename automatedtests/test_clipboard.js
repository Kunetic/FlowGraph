// Tests for copying and pasting.

import assert from "node:assert/strict";
import { test } from "node:test";

import { findClipCenter, pasteClip } from "../sourcecode/editor/clip_paste.js";
import { makeClip, parseClip } from "../sourcecode/editor/clipboard.js";

const graph = {
  version: 1,
  nodes: [
    { id: "a", nested: true }, { id: "in", parent: "a" }, { id: "in2", parent: "a" }, { id: "b" },
  ],
  connectors: [
    { id: "inner", from: "in", to: "in2" },
    { id: "loose", from: "in", parent: "a" },
    { id: "out", from: "a", to: "b" },
  ],
  layout: { loose: { to: { x: 7, y: 8 } }, in: { x: 1, y: 2 } },
};
const places = new Map([["a", { x: 0, y: 0 }], ["b", { x: 300, y: 0 }]]);
const ends = new Map([["out", { from: { x: 120, y: 24 }, to: { x: 300, y: 24 } }]]);
const shown = { source: "file.json", level: null, places, ends };
const where = { source: "file.json", level: null, offset: { x: 10, y: 20 }, viewPositions: places };

/** Copy a selection and read it back, as the clipboard would. */
const copy = (...ids) => parseClip(JSON.stringify(makeClip(graph, new Set(ids), shown)));
const lineOf = (result, id) => result.graph.connectors.find((line) => line.id === id);

test("a copied node brings its contents and the lines between them", () => {
  const result = pasteClip(graph, copy("a"), where);

  assert.deepEqual(result.ids, ["n1"]);
  assert.deepEqual(result.graph.nodes.slice(4), [
    { id: "n1", nested: true }, { id: "n2", parent: "n1" }, { id: "n3", parent: "n1" },
  ]);
  assert.deepEqual(lineOf(result, "c1"), { id: "c1", from: "n2", to: "n3" });
  assert.deepEqual(lineOf(result, "c2"), { id: "c2", from: "n2", parent: "n1" });
  assert.deepEqual(result.graph.layout.n1, { x: 10, y: 20 });
  assert.deepEqual(result.graph.layout.n2, { x: 1, y: 2 });
  assert.deepEqual(result.graph.layout.c2, { to: { x: 7, y: 8 } });
});

test("a selected line stays attached to nodes on the level", () => {
  const result = pasteClip(graph, copy("out"), where);

  assert.deepEqual(lineOf(result, "c1"), { id: "c1", from: "a", to: "b" });
});

test("in another file a line to a node that was not copied is left free", () => {
  const result = pasteClip(graph, copy("a", "out"), { ...where, source: "other.json" });

  assert.deepEqual(lineOf(result, "c3"), { id: "c3", from: "n1", parent: null });
  assert.deepEqual(result.graph.layout.c3, { to: { x: 310, y: 44 } });
  assert.deepEqual(result.ids, ["n1", "c3"]);
});

test("pasting into a node puts the copies inside it", () => {
  const result = pasteClip(graph, copy("b"), { ...where, level: "a" });

  assert.deepEqual(result.graph.nodes.at(-1), { id: "n1", parent: "a" });
});

test("the middle of a clip includes node sizes", () => {
  assert.deepEqual(findClipCenter(copy("a", "b")), { x: 210, y: 24 });
});

test("other clipboard text is ignored", () => {
  const loop = { flowgraph: "clip", connectors: [], layout: {}, nodes: [{ id: "x", parent: "x" }] };

  for (const text of ["hello", "{}", "null", "[1]", JSON.stringify(loop)]) {
    assert.equal(parseClip(text), null, text);
  }
});

test("a whole graph file can be pasted, with or without positions", () => {
  const file = {
    version: 1,
    nodes: [{ id: "box", label: "Box" }, { id: "inner", parent: "box" }, { id: "other" }],
    connectors: [{ id: "line", from: "inner", to: "other", label: "uses" }],
  };
  const result = pasteClip(graph, parseClip(JSON.stringify(file)), where);

  assert.deepEqual(result.ids, ["n1", "n3"]);
  assert.deepEqual(result.graph.nodes.slice(4), [
    { id: "n1", label: "Box" }, { id: "n2", parent: "n1" }, { id: "n3" },
  ]);
  assert.deepEqual(lineOf(result, "c1"), { id: "c1", from: "n2", to: "n3", label: "uses" });
  assert.equal(result.graph.layout.n1, undefined);

  const placed = parseClip(JSON.stringify({ ...file, layout: { box: { x: 5, y: 6 } } }));
  assert.deepEqual(pasteClip(graph, placed, where).graph.layout.n1, { x: 15, y: 26 });
});

test("a graph file that is broken is ignored", () => {
  const broken = [
    { version: 1, nodes: [{ label: "no id" }], connectors: [] },
    { version: 1, nodes: [] },
    { version: 1, nodes: [], connectors: [], layout: null },
  ];

  for (const file of broken) {
    assert.equal(parseClip(JSON.stringify(file)), null, JSON.stringify(file));
  }
});

// A node on level "a" with a line to the outside node "b", copied together with b's box.
const linkGraph = {
  version: 1,
  nodes: [{ id: "a" }, { id: "in", parent: "a" }, { id: "b" }, { id: "c" }],
  connectors: [{ id: "toB", from: "in", to: "b" }],
};
const linkShown = {
  source: "file.json",
  level: "a",
  places: new Map([["in", { x: 0, y: 0 }]]),
  ends: new Map([["toB", { from: { x: 120, y: 24 }, to: { x: 300, y: 24 } }]]),
  links: [{ nodeId: "b", x: 300, y: 0 }],
};
const linkClip = parseClip(JSON.stringify(
  makeClip(linkGraph, new Set(["in", JSON.stringify(["stub", "b"])]), linkShown),
));

test("a copied outside node comes along as a link, with its line", () => {
  assert.deepEqual(linkClip.links, [{ nodeId: "b", x: 300, y: 0 }]);
  assert.deepEqual(linkClip.connectors.map((line) => line.id), ["toB"]);
});

test("in the same file the link and its line are pasted onto the new level", () => {
  const result = pasteClip(linkGraph, linkClip, { ...where, level: "c" });

  assert.deepEqual(result.graph.outside.c.b, { x: 310, y: 20, link: true });
  assert.deepEqual(lineOf(result, "c1"), { id: "c1", from: "n1", to: "b" });
  assert.ok(result.ids.includes(JSON.stringify(["stub", "b"])));
});

test("in another file the link is left out, and its line end is free", () => {
  const result = pasteClip(linkGraph, linkClip, { ...where, source: "other.json", level: "c" });

  assert.equal(result.graph.outside, undefined);
  assert.equal(lineOf(result, "c1").to, undefined);
});

// Only the line to b, as Ctrl+D copies it.
const lineClip = parseClip(JSON.stringify(
  makeClip(linkGraph, new Set(["toB"]), { ...linkShown, links: [] }),
));

test("a line stays attached to an outside node whose stub is shown where it is pasted", () => {
  const result = pasteClip(linkGraph, lineClip, { ...where, level: "a", outsideIds: ["b"] });

  assert.deepEqual(lineOf(result, "c1"), { id: "c1", from: "in", to: "b" });
});

test("without a stub where it is pasted, the line end to an outside node is free", () => {
  const result = pasteClip(linkGraph, lineClip, { ...where, level: "a" });

  assert.equal(lineOf(result, "c1").from, "in");
  assert.equal(lineOf(result, "c1").to, undefined);
});

test("a pasted line between two stubs keeps only its tail attached", () => {
  const result = pasteClip(linkGraph, lineClip, { ...where, level: "c", outsideIds: ["in", "b"] });

  assert.equal(lineOf(result, "c1").from, "in");
  assert.equal(lineOf(result, "c1").to, undefined);
  assert.equal(lineOf(result, "c1").parent, "c");
});

test("a copied line brings its control points, moved like the rest", () => {
  const curved = { ...linkGraph, layout: { toB: { via: [{ x: 100, y: 100 }] } } };
  const clip = parseClip(JSON.stringify(
    makeClip(curved, new Set(["toB"]), { ...linkShown, links: [] }),
  ));
  const result = pasteClip(curved, clip, { ...where, level: "a", outsideIds: ["b"] });

  assert.deepEqual(result.graph.layout.c1.via, [{ x: 110, y: 120 }]);
});
