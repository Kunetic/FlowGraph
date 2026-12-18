// Tests for what is attached to nodes.

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  addTextBox, moveAttachment, removeAttachment, setText,
} from "../sourcecode/editor/decorations.js";
import { findIconRowWidth, placeIcons } from "../sourcecode/editor/icon_layout.js";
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

test("an attachment can be moved to the end of another node's list", () => {
  const two = { nodes: [...added.nodes, { id: "b", attachments: [{ type: "text", text: "B" }] }] };
  const moved = moveAttachment(two, "a", 0, "b");

  assert.deepEqual(moved.nodes[0].attachments, [{ type: "text" }, { type: "text" }]);
  assert.deepEqual(moved.nodes[1].attachments, [{ type: "text", text: "B" }, other]);
});

test("an attachment stays put on its own node, a missing node or a missing place", () => {
  const two = { nodes: [...graph.nodes, { id: "b" }] };

  assert.equal(moveAttachment(two, "a", 0, "a"), two);
  assert.equal(moveAttachment(two, "a", 0, "nowhere"), two);
  assert.equal(moveAttachment(two, "a", 5, "b"), two);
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

test("icons sit in a row on the lower edge, ending near the right end", () => {
  const icons = [1, 2, 3].map((index) => ({ kind: "text", index }));
  const places = placeIcons({ x: 0, y: 0, width: 200, height: 60, icons });

  // Each icon is 36 wide with 6 between them, 10 from the right end, half below the edge.
  assert.deepEqual(places.map(({ x, y }) => [x, y]), [[70, 42], [112, 42], [154, 42]]);
  assert.equal(findIconRowWidth(3), 140);
  assert.equal(findIconRowWidth(0), 0);
});
