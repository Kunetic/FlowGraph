// Improves an arrangement by moving one node at a time, as you would by hand.
// A node tries spots around the nodes it is connected to, small nudges and swaps.
// A move is kept when it makes the arrangement neater. See layout_cost.js.

import {
  HEIGHT_WEIGHT, scoreCrossing, scoreLine, scoreThroughNode, scoreTurn, USUAL_LENGTH,
} from "./layout_cost.js";

// Room that must stay free between two nodes.
const GAP = { x: 60, y: 40 };
// Directions around a neighbour, in degrees. Level and upright give straight lines.
const ANGLES = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
const REACHES = [0.8, 1, 1.3];
const NUDGES = [-60, -20, 20, 60];
const MOST_ROUNDS = 40;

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
      hasImproved = tryMoves(node, nodes, lines) || hasImproved;
    }
  }
}

/** The total cost of an arrangement. */
export function scorePlaces(nodes, lines) {
  return scoreAround(new Set(nodes), nodes, lines);
}

/** Try every move for one node and keep the best. True if that was an improvement. */
function tryMoves(node, nodes, lines) {
  let best = null;
  let bestGain = 1e-6;
  const moves = [
    ...findSpots(node, lines).map((spot) => [[node, spot]]),
    ...nodes.filter((other) => other !== node)
      .map((other) => [[node, { x: other.x, y: other.y }], [other, { x: node.x, y: node.y }]]),
  ];

  for (const move of moves) {
    const gain = findGain(move, nodes, lines);
    if (gain > bestGain) {
      [best, bestGain] = [move, gain];
    }
  }
  best?.forEach(([moved, spot]) => Object.assign(moved, spot));

  return best !== null;
}

/** Places worth trying: around each neighbour, and a little to every side. */
function findSpots(node, lines) {
  const neighbours = lines.filter((line) => line.from === node || line.to === node)
    .map((line) => (line.from === node ? line.to : line.from));
  const around = neighbours.flatMap((other) => ANGLES.flatMap((angle) => REACHES.map((reach) => {
    const turn = (angle * Math.PI) / 180;
    return {
      x: Math.round(other.x + Math.cos(turn) * USUAL_LENGTH * reach),
      y: Math.round(other.y + (Math.sin(turn) * USUAL_LENGTH * reach) / HEIGHT_WEIGHT),
    };
  })));
  const nudged = NUDGES.flatMap((step) => [
    { x: node.x + step, y: node.y }, { x: node.x, y: node.y + step },
  ]);
  // Lining up with a neighbour straightens the line to it.
  const lined = neighbours.flatMap((other) => [
    { x: node.x, y: other.y }, { x: other.x, y: node.y },
  ]);

  return [...around, ...nudged, ...lined];
}

/** How much neater a move makes things. Moves that put nodes on each other give nothing. */
function findGain(move, nodes, lines) {
  const moved = new Set(move.map(([node]) => node));
  const before = scoreAround(moved, nodes, lines);
  const old = move.map(([node]) => ({ x: node.x, y: node.y }));

  move.forEach(([node, spot]) => Object.assign(node, spot));
  const isFree = [...moved].every((node) => nodes.every((other) => (
    other === node || !isTooClose(node, other)
  )));
  const gain = isFree ? before - scoreAround(moved, nodes, lines) : -Infinity;
  move.forEach(([node], index) => Object.assign(node, old[index]));

  return gain;
}

/** True if two nodes leave less than the needed room between them. */
function isTooClose(a, b) {
  return Math.abs(a.x - b.x) < (a.width + b.width) / 2 + GAP.x
    && Math.abs(a.y - b.y) < (a.height + b.height) / 2 + GAP.y;
}

/** The part of the cost that depends on where some nodes are. */
function scoreAround(moved, nodes, lines) {
  let score = 0;

  lines.forEach((line, index) => {
    const isMoved = moved.has(line.from) || moved.has(line.to);
    if (isMoved) {
      score += scoreLine(line.from, line.to, line.isOneWay);
    }
    for (const node of isMoved ? nodes : moved) {
      if (node !== line.from && node !== line.to) {
        score += scoreThroughNode(line.from, line.to, node);
      }
    }
    // Every pair of lines is counted once, if either of them moves.
    lines.forEach((other, otherIndex) => {
      const isOtherMoved = moved.has(other.from) || moved.has(other.to);
      if (isMoved && (!isOtherMoved || otherIndex > index)) {
        score += scoreCrossing([line.from, line.to], [other.from, other.to]);
      }
    });
  });

  return score + scoreFlow(moved, nodes, lines);
}

/**
 * The cost of turns in the flow. At each node only the straightest way through counts,
 * so one line of thought runs straight and branches are free to leave it.
 */
function scoreFlow(moved, nodes, lines) {
  let score = 0;

  for (const node of nodes) {
    const before = lines.filter((line) => line.to === node).map((line) => line.from);
    const after = lines.filter((line) => line.from === node).map((line) => line.to);
    const isAffected = [node, ...before, ...after].some((item) => moved.has(item));
    if (isAffected && before.length > 0 && after.length > 0) {
      score += Math.min(...before.flatMap((from) => after.map((to) => scoreTurn(from, node, to))));
    }
  }

  return score;
}
