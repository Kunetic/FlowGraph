// Tests for what each level of a graph shows.

import assert from "node:assert/strict";
import { test } from "node:test";

import { buildView } from "../sourcecode/editor/view_builder.js";

const graph = {
  nodes: [
    { id: "app" }, { id: "core", parent: "app" }, { id: "parser", parent: "core" },
    { id: "ui", parent: "app" }, { id: "db" },
  ],
  connectors: [
    { id: "request", from: "ui", to: "parser" },
    { id: "save", from: "parser", to: "db" },
    { id: "loose", from: "parser" },
    { id: "topLoose", from: "parser", parent: null },
  ],
};

/** Write the lines of a view in a short form. */
function lines(openId) {
  const name = (id) => (id.startsWith("[") ? JSON.parse(id).slice(0, 2).join("-") : id);

  return buildView(graph, openId).connectors
    .map((line) => `${line.id}:${name(line.from)}>${name(line.to)}`);
}

test("the top level shows closed boxes and hides what is inside them", () => {
  assert.deepEqual(lines(null), ["save:app>db", "topLoose:app>free-to"]);
});

test("lines that leave a level end at stubs", () => {
  assert.deepEqual(lines("app"), ["request:ui>core", "save:core>stub-right"]);
});

test("a free end is shown on the level of the node it hangs from", () => {
  assert.deepEqual(
    lines("core"),
    ["request:stub-left>parser", "save:parser>stub-right", "loose:parser>free-to"],
  );
});

test("an empty node can be viewed, a missing one falls back to the top", () => {
  assert.deepEqual(buildView(graph, "db").path.map((step) => step.id), ["db"]);
  assert.deepEqual(buildView(graph, "gone").path, []);
});
