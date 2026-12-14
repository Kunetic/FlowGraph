// Tests for arrow tips at either end.

import assert from "node:assert/strict";
import { test } from "node:test";

import { hasArrow, withArrow } from "../sourcecode/editor/arrows.js";

test("a line without a setting has a head only", () => {
  assert.equal(hasArrow({}, "to"), true);
  assert.equal(hasArrow({}, "from"), false);
});

test("every mix of head and tail is stored and read back", () => {
  for (const [head, tail, stored] of [
    [true, false, undefined], [true, true, "both"], [false, true, "tail"], [false, false, "none"],
  ]) {
    const line = withArrow(withArrow({ id: "c", arrow: "both" }, "to", head), "from", tail);

    assert.equal(line.arrow, stored);
    assert.deepEqual([hasArrow(line, "to"), hasArrow(line, "from")], [head, tail]);
  }
});
