// Tests for how big a node box is made for its label.

import assert from "node:assert/strict";
import { test } from "node:test";

import { placeNodes } from "../sourcecode/editor/node_placement.js";

const LETTER = 8;
const LINE = 18;

/** Stand in for the browser: each letter is 8 wide, and text wraps into lines 18 high. */
function measureLabel(text, maxWidth) {
  const width = Math.min(text.length * LETTER, maxWidth);
  const lines = Math.ceil((text.length * LETTER) / maxWidth);

  return { width, height: lines * LINE };
}

/** Place one node with a label, at a saved spot so no layout is worked out. */
function placeOne(label, saved = {}, icons = []) {
  const view = { nodes: [{ id: "a", label, icons }], stubs: [], freeEnds: [], connectors: [] };

  return placeNodes(view, { a: { x: 0, y: 0, ...saved } }, measureLabel).get("a");
}

test("a short label gets a standard box", () => {
  const box = placeOne("Server");

  assert.deepEqual([box.width, box.height], [120, 48]);
});

test("a long label makes the box wider, up to 300, then taller", () => {
  const box = placeOne("x".repeat(120));

  // 960 pixels of text wrap into 4 lines of 268, plus 5 above and below.
  assert.equal(box.width, 300);
  assert.equal(box.minHeight, 4 * LINE + 10);
  assert.equal(box.height, 4 * LINE + 10 + 12);
  assert.equal(box.minWidth, 120);
});

test("a box made narrow keeps its width and grows down to fit the wrapped label", () => {
  const box = placeOne("x".repeat(40), { width: 120, height: 48 });

  // 320 pixels of text wrap into 4 lines of 88.
  assert.equal(box.width, 120);
  assert.equal(box.height, 4 * LINE + 10);
});

test("a short label with icons gets a box as high as one without", () => {
  const box = placeOne("Short", {}, [{ kind: "text", index: 0 }]);

  // 40 of text, centered, with 6 to spare and the icon reaching 46 in from the right end.
  assert.equal(box.width, 40 + 2 * (46 + 6));
  assert.deepEqual([box.minHeight, box.height], [32, 48]);
});

test("a label that reaches the icons gets their inside half free above and below", () => {
  const box = placeOne("x".repeat(120), {}, [{ kind: "text", index: 0 }]);

  assert.equal(box.width, 300);
  assert.equal(box.minHeight, 4 * LINE + 10 + 2 * 18);
});

test("a box is never narrower than its row of icons", () => {
  const icons = [0, 1, 2, 3, 4].map((index) => ({ kind: "text", index }));
  const box = placeOne("Short", { width: 100 }, icons);

  // Five icons of 36 with 6 between them, and 10 at each end.
  assert.equal(box.minWidth, 224);
  assert.equal(box.width, 224);
});

test("a box without a saved width leaves room for its label left of the icons", () => {
  const icons = [0, 1].map((index) => ({ kind: "text", index }));
  const box = placeOne("Short", {}, icons);

  // Two icons reach 88 in from the right end.
  assert.equal(box.width, 40 + 2 * (88 + 6));
  assert.equal(box.minHeight, 32);
});
