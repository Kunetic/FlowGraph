// Tests for reading Markdown.

import assert from "node:assert/strict";
import { test } from "node:test";

import { parseMarkdown } from "../sourcecode/editor/markdown.js";

const plain = (text) => ({ type: "text", text });
const spans = (text) => parseMarkdown(text)[0].spans;

test("headings, lists, code and paragraphs are blocks", () => {
  const text = "# Title\n\n- one\n- two\n1. first\n\n```\n**x**\n```\nlast\nline";

  assert.deepEqual(parseMarkdown(text).map((block) => block.type),
    ["heading", "list", "list", "code", "paragraph"]);
  assert.equal(parseMarkdown(text)[1].items.length, 2);
  assert.equal(parseMarkdown(text)[3].text, "**x**");
  assert.deepEqual(parseMarkdown(text)[4].spans, [plain("last"), plain("\n"), plain("line")]);
});

test("bold, italic, code and links are found in a line", () => {
  assert.deepEqual(spans("a **b** *c* `d_e`").map((span) => span.type),
    ["text", "bold", "text", "italic", "text", "code"]);
  assert.deepEqual(spans("[site](https://example.com)"),
    [{ type: "link", text: "site", address: "https://example.com" }]);
});

test("unsafe links and HTML stay plain text", () => {
  assert.deepEqual(spans("[x](javascript:void)"), [plain("[x](javascript:void)")]);
  assert.deepEqual(spans("<img src=x>"), [plain("<img src=x>")]);
});

test("stars and underscores in ordinary writing are left alone", () => {
  assert.deepEqual(spans("2 * 3 * 4 and snake_case_name"),
    [plain("2 * 3 * 4 and snake_case_name")]);
});

test("indented list lines become lists inside lists", () => {
  const [list, ...rest] = parseMarkdown("- one\n  - inner\n    1. deep\n- two");

  assert.equal(rest.length, 0);
  assert.equal(list.items.length, 2);
  assert.deepEqual(list.items[0].lists[0].items[0].spans, [plain("inner")]);
  assert.equal(list.items[0].lists[0].items[0].lists[0].ordered, true);
});
