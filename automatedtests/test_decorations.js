// Tests for what is attached to nodes.

import assert from "node:assert/strict";
import { test } from "node:test";

import { addTextBox, removeAttachment, setText } from "../sourcecode/editor/decorations.js";
import { findIconHeight, placeIcons } from "../sourcecode/editor/icon_layout.js";
import { buildView } from "../sourcecode/editor/view_builder.js";

const other = { type: "other", size: 1 };
const graph = { nodes: [{ id: "a", attachments: [other] }], connectors: [] };
const added = addTextBox(addTextBox(graph, "a"), "a");

test("a node can have several text boxes, next to what it had", () => {
  assert.deepEqual(added.nodes[0].attachments, [other, { type: "text" }, { type: "text" }]);
});

test("text is stored in the chosen box, and empty text left out", () => {
  const written = setText(added, "a", 2, "Hello");

  assert.deepEqual(written.nodes[0].attachments[2], { type: "text", text: "Hello" });
  assert.equal(setText(written, "a", 2, "Hello"), written);
  assert.deepEqual(setText(written, "a", 2, "  ").nodes[0], added.nodes[0]);
  assert.equal(setText(written, "a", 0, "not a text box"), written);
});

test("removing attachments ends with a plain node", () => {
  const bare = removeAttachment(graph, "a", 0);

  assert.deepEqual(bare.nodes[0], { id: "a" });
  assert.equal(removeAttachment(bare, "a", 0), bare);
});

test("a node shows an icon per attachment, and one for a nested graph", () => {
  const nested = { ...added, nodes: [{ ...added.nodes[0], nested: true }] };

  assert.deepEqual(buildView(nested, null).nodes[0].icons, [
    { kind: "unknown", index: 0 }, { kind: "text", index: 1 }, { kind: "text", index: 2 },
    { kind: "graph", index: "graph" },
  ]);
});

test("icons wrap into centered rows", () => {
  const icons = [1, 2, 3].map((index) => ({ kind: "text", index }));
  const places = placeIcons({ x: 0, y: 0, width: 90, height: 118, icons });

  assert.deepEqual(places.map(({ x, y }) => [x, y]), [[6, 28], [48, 28], [27, 70]]);
  assert.equal(findIconHeight(3, 90), 118);
});

test("icons move down under a title of several lines", () => {
  const places = placeIcons({ x: 0, y: 0, width: 90, height: 200, titleHeight: 60, icons: [{}] });

  assert.equal(findIconHeight(3, 90, 60), 150);
  assert.equal(places[0].y, 66);
});

test("the room under the title is there when the box is tall enough", () => {
  const firstY = (height) => placeIcons({ x: 0, y: 0, width: 120, height, icons: [{}] })[0].y;

  assert.deepEqual([76, 79, 82, 200].map(firstY), [28, 31, 34, 34]);
});
