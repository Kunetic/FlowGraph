// Improves an arrangement by moving one node at a time, as you would by hand.
// A node tries spots around the nodes it is connected to, spots that carry on a straight
// line, small nudges and swaps. It may take everything that follows it along.
// A move is kept when it makes the arrangement neater. See layout_cost.js.

import {
  HEIGHT_WEIGHT, scoreCrossing, scoreLine, scoreThroughNode, USUAL_LENGTH,
} from "./layout_cost.js";
import { scoreFlow } from "./layout_flow.js";

// Room that must stay free between two nodes.
const GAP = { x: 90, y: 60 };
// Directions around a neighbour, in degrees. These are the tidy angles.
const ANGLES = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
const REACHES = [0.8, 1, 1.3];
const NUDGES = [-120, -40, -10, 10, 40, 120];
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
  const moves = findMoves(node, nodes, lines);

  for (const move of moves) {
    const gain = findGain(move, nodes, lines);
    if (gain > bestGain) {
      [best, bestGain] = [move, gain];
    }
  }
  best?.forEach(([moved, spot]) => Object.assign(moved, spot));

  return best !== null;
}

/** Every move worth trying. Each is a list of [node, new place]. */
function findMoves(node, nodes, lines) {
  const straight = findStraightSpots(node, lines);
  const followers = findFollowers(node, lines);
  // The node and what follows it shift together, which keeps their arrangement.
  const together = followers.length === 0 ? [] : straight.map((spot) => [
    [node, spot],
    ...followers.map((other) => [other, {
      x: other.x + spot.x - node.x, y: other.y + spot.y - node.y,
    }]),
  ]);
  const swaps = nodes.filter((other) => other !== node)
    .map((other) => [[node, { x: other.x, y: other.y }], [other, { x: node.x, y: node.y }]]);

  return [
    ...[...findSpots(node, lines), ...straight].map((spot) => [[node, spot]]),
    ...together,
    ...swaps,
  ];
}

/** The nodes that can be reached from a node along the lines, without what leads to it. */
function findFollowers(node, lines) {
  const before = findReached(node, lines, "to", "from");

  return [...findReached(node, lines, "from", "to")].filter((other) => !before.has(other));
}

/** Walk the lines from one of their ends to the other, as far as they go. */
function findReached(node, lines, start, end) {
  const reached = new Set();
  const waiting = [node];

  while (waiting.length > 0) {
    const current = waiting.pop();
    for (const line of lines) {
      if (line[start] === current && line[end] !== node && !reached.has(line[end])) {
        reached.add(line[end]);
        waiting.push(line[end]);
      }
    }
  }

  return reached;
}

/** Places that put a node on a straight line with two others. */
function findStraightSpots(node, lines) {
  const before = lines.filter((line) => line.to === node).map((line) => line.from);
  const after = lines.filter((line) => line.from === node).map((line) => line.to);
  // Between what leads in and what leads out.
  const between = before.flatMap((from) => after.flatMap((to) => [
    { x: Math.round((from.x + to.x) / 2), y: Math.round((from.y + to.y) / 2) },
    findNearest(node, from, to),
  ]));
  // Beyond the end of a line that leads in, or ahead of one that leads out.
  const beyond = before.flatMap((from) => lines.filter((line) => line.to === from)
    .flatMap((line) => extend(line.from, from)));
  const ahead = after.flatMap((to) => lines.filter((line) => line.from === to)
    .flatMap((line) => extend(line.to, to)));

  return [...between, ...beyond, ...ahead];
}

/** The closest spot to a node on the line through two others. */
function findNearest(node, from, to) {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const share = ((node.x - from.x) * dx + (node.y - from.y) * dy) / (dx * dx + dy * dy || 1);

  return { x: Math.round(from.x + dx * share), y: Math.round(from.y + dy * share) };
}

/** Spots that carry on from one node through another, in the same direction. */
function extend(from, through) {
  const [dx, dy] = [through.x - from.x, through.y - from.y];
  const length = Math.hypot(dx, dy * HEIGHT_WEIGHT) || 1;

  return REACHES.map((reach) => ({
    x: Math.round(through.x + (dx * USUAL_LENGTH * reach) / length),
    y: Math.round(through.y + (dy * USUAL_LENGTH * reach) / length),
  }));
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

  return score + scoreFlow(moved, lines);
}
