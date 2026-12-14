// Improves an arrangement by moving one node at a time, as you would by hand.
// The moves come from layout_moves.js, and a loop may also be set out as an even shape.
// A move is kept when it makes the arrangement neater. See layout_cost.js.

import { scoreCrossing, scoreLine, scoreThroughNode, USUAL_LENGTH } from "./layout_cost.js";
import { scoreFlow, scoreOpenings } from "./layout_flow.js";
import { findMoves } from "./layout_moves.js";
import { findRings, findRingShapes, scoreInside, scoreRing } from "./layout_rings.js";

// Room that must stay free between two nodes.
const GAP = { x: 90, y: 60 };
const MOST_ROUNDS = 40;
// The sides of an even shape are shorter than the usual length, which is for level lines.
const RING_SIDE = USUAL_LENGTH * 0.82;

// The loops and the lines that carry the flow, worked out once for each set of lines.
const known = new WeakMap();

/**
 * Move nodes until no single move helps.
 *
 * @param {object[]} nodes {id, x, y, width, height} with x and y at the center. Changed in place.
 * @param {{from: object, to: object, isOneWay: boolean}[]} lines Lines between those nodes.
 */
export function improvePlaces(nodes, lines) {
  let hasImproved = true;

  for (let round = 0; round < MOST_ROUNDS && hasImproved; round += 1) {
    hasImproved = false;
    for (const node of nodes) {
      hasImproved = keepBest(findMoves(node, nodes, lines), nodes, lines) || hasImproved;
    }
    for (const ring of describe(lines).rings) {
      hasImproved = keepBest(findRingShapes(ring, RING_SIDE), nodes, lines) || hasImproved;
    }
  }
}

/**
 * The most promising ways to set out the largest loop first, as starts for improving.
 * The nodes around the loop are set outside it, and each way in above what it leads to.
 *
 * @param {object[]} nodes The nodes. They are left as they were.
 * @param {object[]} lines The lines between them.
 * @param {number} count How many to give back.
 * @returns {object[][]} Moves of [node, new place], the neatest first.
 */
export function findRingStarts(nodes, lines, count) {
  const [largest] = [...describe(lines).rings].sort((a, b) => b.length - a.length);
  // A triangle is easily found one move at a time.
  if (largest === undefined || largest.length < 4) {
    return [];
  }

  const scored = findRingShapes(largest, RING_SIDE).map((shape) => {
    const move = [...shape, ...placeOutsiders(shape, lines)];
    const old = move.map(([node]) => ({ x: node.x, y: node.y }));
    move.forEach(([node, spot]) => Object.assign(node, spot));
    const score = scorePlaces(nodes, lines);
    move.forEach(([node], index) => Object.assign(node, old[index]));
    return { move, score };
  });

  return scored.sort((a, b) => a.score - b.score).slice(0, count).map(({ move }) => move);
}

/** Moves that put the nodes joined to a loop outside it, as it will be once set out. */
function placeOutsiders(shape, lines) {
  const places = new Map(shape);
  const average = (spots, axis) => spots.reduce((sum, spot) => sum + spot[axis], 0) / spots.length;
  const center = { x: average([...places.values()], "x"), y: average([...places.values()], "y") };
  const outsiders = new Set(lines.flatMap((line) => [line.from, line.to])
    .filter((node) => !places.has(node)));

  return [...outsiders].flatMap((node) => {
    const joined = lines.filter((line) => line.from === node || line.to === node)
      .map((line) => places.get(line.from === node ? line.to : line.from))
      .filter((spot) => spot !== undefined);
    if (joined.length === 0) {
      return [];
    }
    const near = { x: average(joined, "x"), y: average(joined, "y") };
    const isEntry = lines.some((line) => line.isEntry && line.from === node);
    return [[node, isEntry ? { x: near.x, y: near.y - RING_SIDE } : stepOut(near, center)]];
  });
}

/** A spot further from the middle of a loop than a point on it. */
function stepOut(near, center) {
  const length = Math.hypot(near.x - center.x, near.y - center.y) || 1;

  return {
    x: Math.round(near.x + ((near.x - center.x) / length) * RING_SIDE),
    y: Math.round(near.y + ((near.y - center.y) / length) * RING_SIDE),
  };
}

/** The total cost of an arrangement. */
export function scorePlaces(nodes, lines) {
  return scoreAround(new Set(nodes), nodes, lines);
}

/** The loops among the lines, and the one way lines outside them, which show the flow. */
function describe(lines) {
  if (!known.has(lines)) {
    const rings = findRings(lines);
    const isInRing = (line) => rings.some((ring) => (
      ring.includes(line.from) && ring.includes(line.to)
    ));
    const flow = lines.filter((line) => line.isOneWay && !isInRing(line));
    known.set(lines, { rings, flow });
  }

  return known.get(lines);
}

/** Try some moves and keep the best one. True if that was an improvement. */
function keepBest(moves, nodes, lines) {
  let best = null;
  let bestGain = 1e-6;

  for (const move of moves) {
    const gain = findGain(move, nodes, lines);
    if (gain > bestGain) {
      [best, bestGain] = [move, gain];
    }
  }
  best?.forEach(([moved, spot]) => Object.assign(moved, spot));

  return best !== null;
}

/** How much neater a move makes things. Moves that put nodes on each other give nothing. */
function findGain(move, nodes, lines) {
  const moved = new Set(move.map(([node]) => node));
  const old = move.map(([node]) => ({ x: node.x, y: node.y }));
  const putBack = () => move.forEach(([node], index) => Object.assign(node, old[index]));

  move.forEach(([node, spot]) => Object.assign(node, spot));
  // Most moves are ruled out here, which saves scoring them.
  const isFree = move.every(([node]) => nodes.every((other) => (
    other === node || !isTooClose(node, other)
  )));
  if (!isFree) {
    putBack();
    return -Infinity;
  }
  const after = scoreAround(moved, nodes, lines);
  putBack();

  return scoreAround(moved, nodes, lines) - after;
}

/** True if two nodes leave less than the needed room between them. */
function isTooClose(a, b) {
  return Math.abs(a.x - b.x) < (a.width + b.width) / 2 + GAP.x
    && Math.abs(a.y - b.y) < (a.height + b.height) / 2 + GAP.y;
}

/** The part of the cost that depends on where some nodes are. */
function scoreAround(moved, nodes, lines) {
  let score = 0;

  const movedLines = lines.map((line) => moved.has(line.from) || moved.has(line.to));

  lines.forEach((line, index) => {
    const isMoved = movedLines[index];
    if (isMoved) {
      score += scoreLine(line.from, line.to, line.isOneWay, line.isEntry);
    }
    for (const node of isMoved ? nodes : moved) {
      if (node !== line.from && node !== line.to) {
        score += scoreThroughNode(line.from, line.to, node);
      }
    }
    // Every pair of lines is counted once, if either of them moves.
    if (isMoved) {
      lines.forEach((other, otherIndex) => {
        if (!movedLines[otherIndex] || otherIndex > index) {
          score += scoreCrossing(line, other);
        }
      });
    }
  });

  const { rings, flow } = describe(lines);
  score += scoreLoops(moved, nodes, rings);

  // A loop has its own shape, so the straight runs are looked for outside loops.
  return score + scoreFlow(moved, flow) + scoreOpenings(moved, lines);
}

/** The cost of the loops' shapes, and of nodes that stand inside them. */
function scoreLoops(moved, nodes, rings) {
  let score = 0;

  for (const ring of rings) {
    const isRingMoved = ring.some((node) => moved.has(node));
    score += isRingMoved ? scoreRing(ring) : 0;
    for (const node of isRingMoved ? nodes : moved) {
      score += scoreInside(node, ring);
    }
  }

  return score;
}
