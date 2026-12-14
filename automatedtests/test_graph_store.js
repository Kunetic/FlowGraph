// Tests for undo, unsaved changes and saving.

import assert from "node:assert/strict";
import { test } from "node:test";

import { GraphStore } from "../sourcecode/editor/graph_store.js";

const first = { name: "first" };
const second = { name: "second" };

/** Make a store whose saves are recorded, with a chosen answer. */
function makeStore(status = "saved") {
  const sent = [];
  const send = async (graph, fingerprint) => {
    sent.push({ graph, fingerprint });
    return { status, fingerprint: "new", errors: [] };
  };
  const store = new GraphStore(first, "old", send, () => {});

  return { store, sent };
}

test("undo goes back and clears the unsaved mark", () => {
  const { store } = makeStore();

  store.apply(second);
  assert.equal(store.hasUnsavedChanges, true);
  store.undo();

  assert.equal(store.graph, first);
  assert.equal(store.hasUnsavedChanges, false);
});

test("the next save uses the new fingerprint", async () => {
  const { store, sent } = makeStore();

  store.apply(second);
  await store.save();
  store.undo();
  await store.save();

  assert.deepEqual(sent.map((item) => item.fingerprint), ["old", "new"]);
});

test("a refused save keeps the changes marked as unsaved", async () => {
  const { store } = makeStore("conflict");

  store.apply(second);
  await store.save();

  assert.equal(store.hasUnsavedChanges, true);
});

test("saving as another file works without changes and takes its fingerprint", async () => {
  const { store, sent } = makeStore();

  await store.saveAs(async () => ({ status: "saved", fingerprint: "other" }));
  store.apply(second);
  await store.save();

  assert.equal(sent[0].fingerprint, "other");
});

test("a cancelled save as keeps the changes marked as unsaved", async () => {
  const { store } = makeStore();

  store.apply(second);
  await store.saveAs(async () => ({ status: "cancelled" }));

  assert.equal(store.hasUnsavedChanges, true);
});

test("nothing is sent without changes, or while a save is running", async () => {
  const { store, sent } = makeStore();

  await store.save();
  store.apply(second);
  await Promise.all([store.save(), store.save()]);

  assert.equal(sent.length, 1);
});
