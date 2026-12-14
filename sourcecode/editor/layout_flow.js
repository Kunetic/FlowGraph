// Scores how straight the flow runs through the nodes of an arrangement.
// At each node the main flow, along the longest chain, counts most. A lesser share goes to
// whichever way through is straightest, so other runs are lined up too where there is room.

import { scoreTurn } from "./layout_cost.js";

const MAIN_SHARE = 1;
const OTHER_SHARE = 0.5;

// The ways through each node, worked out once for each set of lines.
const known = new WeakMap();

/**
 * The cost of the turns that a move can change.
 *
 * @param {Set<object>} moved The nodes that move.
 * @param {{from: object, to: object}[]} lines The lines between the nodes.
 * @returns {number}
 */
export function scoreFlow(moved, lines) {
  if (!known.has(lines)) {
    known.set(lines, findWays(lines));
  }
  let score = 0;

  for (const { node, before, after, main } of known.get(lines)) {
    if ([node, ...before, ...after].some((item) => moved.has(item))) {
      const turns = before.flatMap((from) => after.map((to) => scoreTurn(from, node, to)));
      score += MAIN_SHARE * scoreTurn(main.from, node, main.to) + OTHER_SHARE * Math.min(...turns);
    }
  }

  return score;
}

/** For each node with a way through: what leads in and out, and which of them is the main flow. */
function findWays(lines) {
  const measureBack = makeMeasure(lines, "to", "from");
  const measureAhead = makeMeasure(lines, "from", "to");
  const nodes = new Set(lines.flatMap((line) => [line.from, line.to]));

  return [...nodes].map((node) => {
    const before = lines.filter((line) => line.to === node).map((line) => line.from);
    const after = lines.filter((line) => line.from === node).map((line) => line.to);
    // The neighbour that the longest chain goes on through.
    const longest = (list, measure) => [...list].sort((a, b) => measure(b) - measure(a))[0];
    const main = { from: longest(before, measureBack), to: longest(after, measureAhead) };
    return { node, before, after, main };
  }).filter((way) => way.before.length > 0 && way.after.length > 0);
}

/** Make a function that counts the steps of the longest chain from a node in one direction. */
function makeMeasure(lines, start, end) {
  const lengths = new Map();
  const measure = (node) => {
    if (!lengths.has(node)) {
      // Set first, so that going round a circle ends.
      lengths.set(node, 0);
      const next = lines.filter((line) => line[start] === node).map((line) => line[end]);
      lengths.set(node, Math.max(0, ...next.map((other) => measure(other) + 1)));
    }
    return lengths.get(node);
  };

  return measure;
}
