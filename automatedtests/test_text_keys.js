// Tests for the helping keys of the text editor, short labels and resizing.

import assert from "node:assert/strict";
import { test } from "node:test";

import { resizeBox } from "../sourcecode/editor/box_resize.js";
import {
  LABEL_LIMIT, LINE_LABEL_LIMIT, nameShortly, NODE_LABEL_LIMIT, shortenLabel,
} from "../sourcecode/editor/labels.js";
import { indentLines, toggleMarker } from "../sourcecode/editor/text_keys.js";

/** Make a change to a text, as the editor would. */
const apply = (text, { from, to, insert }) => text.slice(0, from) + insert + text.slice(to);

test("Tab indents the touched lines, and Shift+Tab moves them back", () => {
  const indented = indentLines("a\n- b\n- c", 3, 8, false);

  assert.equal(apply("a\n- b\n- c", indented), "a\n  - b\n  - c");
  assert.deepEqual([indented.start, indented.end], [5, 12]);
  assert.equal(apply("  - b", indentLines("  - b", 4, 4, true)), "- b");
  assert.equal(apply("b", indentLines("b", 0, 0, true)), "b");
});

test("a marker is put around the selection, or taken off", () => {
  const bold = toggleMarker("a word", 2, 6, "**");

  assert.equal(apply("a word", bold), "a **word**");
  assert.equal(apply("a **word**", toggleMarker("a **word**", bold.start, bold.end, "**")),
    "a word");
});

test("a long label is cut to the limit", () => {
  assert.equal(shortenLabel("short"), "short");
  assert.equal([...shortenLabel("x".repeat(80))].length, LABEL_LIMIT);
  assert.ok(shortenLabel("x".repeat(80)).endsWith("…"));
  assert.equal(shortenLabel("x".repeat(80), NODE_LABEL_LIMIT), "x".repeat(80));
  assert.equal([...shortenLabel("x".repeat(600), NODE_LABEL_LIMIT)].length, NODE_LABEL_LIMIT);
  assert.equal([...shortenLabel("x".repeat(200), LINE_LABEL_LIMIT)].length, LINE_LABEL_LIMIT);
});

test("a node label gets a short plain name for the path and outside boxes", () => {
  assert.equal(nameShortly("**World** model\nkeeps track of objects"), "World model");
  assert.equal([...nameShortly("word ".repeat(20))].length, LABEL_LIMIT);
});

test("a box cannot be resized below its minimum size", () => {
  const box = { x: 0, y: 0, width: 160, height: 80, minWidth: 98, minHeight: 47 };

  assert.deepEqual(resizeBox(box, "e", -94, 0), { x: 0, y: 0, width: 98, height: 80 });
  assert.deepEqual(resizeBox(box, "s", 0, -60), { x: 0, y: 0, width: 160, height: 47 });
  assert.deepEqual(resizeBox(box, "nw", 100, 100), { x: 62, y: 33, width: 98, height: 47 });
});
