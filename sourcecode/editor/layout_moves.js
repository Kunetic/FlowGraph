// The moves worth trying for one node when improving an arrangement: spots around the nodes
// it is connected to, spots that carry on a straight line, small nudges and swaps.
// It may take everything that follows it along.

import { HEIGHT_WEIGHT, USUAL_LENGTH } from "./layout_cost.js";

// Directions around a neighbour, in degrees. These are the tidy angles.
const ANGLES = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
const REACHES = [0.8, 1, 1.3];
const NUDGES = [-120, -40, -10, 10, 40, 120];
/** Every move worth trying. Each is a list of [node, new place]. */
export function findMoves(node, nodes, lines) {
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
