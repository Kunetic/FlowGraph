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

/** Shorten the ID of a free end or stub. */
function describe([kind, detail]) {
  return `${kind}-${detail}`;
}

/** Write the lines of a view in a short form. A summary line is named by its ends. */
function lines(openId, options) {
  const name = (id) => (id.startsWith("[") ? describe(JSON.parse(id)) : id);

  return buildView(graph, openId, options).connectors
    .map((line) => `${line.isSummary ? "summary" : line.id}:${name(line.from)}>${name(line.to)}`);
}

test("the top level shows closed boxes and hides what is inside them", () => {
  assert.deepEqual(lines(null), ["topLoose:app>free-to", "summary:app>db"]);
});

test("lines that leave a level end at stubs", () => {
  assert.deepEqual(lines("app"), ["summary:ui>core", "summary:core>stub-db"]);
});

test("lines from inside closed boxes can be hidden, and their stubs with them", () => {
  assert.deepEqual(lines("app", { showSummaries: false }), []);
  assert.deepEqual(buildView(graph, "app", { showSummaries: false }).stubs, []);
  assert.deepEqual(lines("core", { showSummaries: false }).length, 3);
});

test("summary lines between two boxes become one, without a label, with all tips", () => {
  const busy = {
    nodes: [{ id: "a" }, { id: "a1", parent: "a" }, { id: "a2", parent: "a" }, { id: "b" }],
    connectors: [
      { id: "one", from: "a1", to: "b", label: "Calls" },
      { id: "two", from: "b", to: "a2" },
    ],
  };
  const shown = buildView(busy, null).connectors;

  assert.equal(shown.length, 1);
  assert.equal(shown[0].label, undefined);
  assert.equal(shown[0].arrow, "both");
});

test("a free end is shown on the level of the node it hangs from", () => {
  assert.deepEqual(
    lines("core"),
    ["request:stub-ui>parser", "save:parser>stub-db", "loose:parser>free-to"],
  );
});

test("an empty node can be viewed, a missing one falls back to the top", () => {
  assert.deepEqual(buildView(graph, "db").path.map((step) => step.id), ["db"]);
  assert.deepEqual(buildView(graph, "gone").path, []);
});

test("an outside node appears once, on the left if it sends anything in", () => {
  const both = {
    nodes: [{ id: "a" }, { id: "in", parent: "a" }, { id: "b" }],
    connectors: [{ id: "out", from: "in", to: "b" }, { id: "back", from: "b", to: "in" }],
    outside: { a: { b: { x: 5, y: 6 } } },
  };
  const [stub, ...others] = buildView(both, "a").stubs;

  assert.equal(others.length, 0);
  assert.equal(stub.side, "left");
  assert.deepEqual(stub.saved, { x: 5, y: 6 });
});
