// Scores how neat an arrangement of nodes is. Lower is better.
// A node here is {x, y, width, height} with x and y at its center.
// The numbers follow what a person does by hand: lines of about the same length, flow to
// the right or down, runs of nodes in a straight line, tidy angles, open angles between
// lines, and nothing on top of or across anything.

/** The usual distance between connected nodes. Height counts for more than width. */
export const USUAL_LENGTH = 325;
export const HEIGHT_WEIGHT = 1.3;

const WEIGHTS = {
  length: 4, backward: 3, upward: 0.5, entry: 6, entryLevel: 1.5, angle: 0.4, turn: 2.5,
  narrow: 2, pointed: 4, throughNode: 8, crossing: 3,
};
// Lines from one node should be at least this many degrees apart, and never nearly closed.
const OPEN_ANGLE = 60;
const POINTED_ANGLE = 30;
// The angles that look tidy, in degrees from level, with how much less each is liked.
const NICE_ANGLES = [[0, 0], [90, 0], [45, 0.2], [30, 0.4], [60, 0.4]];
// How many degrees off a nice angle counts as much as one whole step down in liking.
const ANGLE_STEP = 15;
// A bend of this many degrees or more is a plain turn.
const FULL_TURN = 45;
// How far to the right or down a line must lean to count as going that way.
const FORWARD = 0.7;
// The room a line needs to pass a node.
const MARGIN = 14;

/**
 * The cost of one line on its own: its length and which way it points.
 *
 * @param {{x: number, y: number}} from
 * @param {{x: number, y: number}} to
 * @param {boolean} isOneWay True if the line has a single arrow, pointing at "to".
 * @param {boolean} [isEntry] True if it is the only line of the node it comes from.
 * @returns {number}
 */
export function scoreLine(from, to, isOneWay, isEntry = false) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy) || 1;
  const length = Math.hypot(dx, dy * HEIGHT_WEIGHT);
  const stretch = (length - USUAL_LENGTH) / USUAL_LENGTH;
  const lean = Math.max(dx, dy) / distance;
  const backward = isOneWay ? Math.max(0, FORWARD - lean) : 0;

  return WEIGHTS.length * stretch * stretch + WEIGHTS.angle * findAngleCost(dx, dy)
    + WEIGHTS.backward * backward + (isOneWay ? findUphillCost(dx, dy, distance, isEntry) : 0);
}

/**
 * The cost of pointing up or to the left. A way into the graph should lead down or right,
 * so for that they count for much more.
 */
function findUphillCost(dx, dy, distance, isEntry) {
  const up = Math.max(0, -dy) / distance;
  const left = Math.max(0, -dx) / distance;

  if (!isEntry) {
    return WEIGHTS.upward * (up + left);
  }
  // Better still, a way in comes from above, not from the side.
  const level = Math.max(0, FORWARD - dy / distance);

  return WEIGHTS.entry * (up + left) + WEIGHTS.entryLevel * level;
}

/** The cost of two lines leaving a node close together. */
export function scoreOpening(degrees) {
  return WEIGHTS.narrow * Math.max(0, 1 - degrees / OPEN_ANGLE)
    + WEIGHTS.pointed * Math.max(0, 1 - degrees / POINTED_ANGLE);
}

/** How far a line is from a tidy angle. Zero for a level or upright line. */
function findAngleCost(dx, dy) {
  const angle = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI;

  return Math.min(...NICE_ANGLES.map(([nice, dislike]) => (
    dislike + Math.abs(angle - nice) / ANGLE_STEP
  )));
}

/**
 * The cost of the flow turning where it passes through a node. Straight on costs nothing.
 * The cost rises from the first degree, so a nearly straight run is made exactly straight.
 */
export function scoreTurn(from, middle, to) {
  const [inX, inY] = [middle.x - from.x, middle.y - from.y];
  const [outX, outY] = [to.x - middle.x, to.y - middle.y];
  const bend = Math.atan2(Math.abs(inX * outY - inY * outX), inX * outX + inY * outY);

  return WEIGHTS.turn * Math.min(1, (bend * 180) / Math.PI / FULL_TURN);
}

/** The cost of a line running through a node it does not belong to. */
export function scoreThroughNode(from, to, node) {
  return crossesBox(from, to, node) ? WEIGHTS.throughNode : 0;
}

/** The cost of two lines crossing. */
export function scoreCrossing({ from: a, to: b }, { from: c, to: d }) {
  // Lines that share a node meet there, which is no crossing.
  if (a === c || a === d || b === c || b === d) {
    return 0;
  }
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  const isCrossing = side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

  return isCrossing ? WEIGHTS.crossing : 0;
}

/** True if the straight line between two points passes through a box. */
function crossesBox(from, to, { x, y, width, height }) {
  let enter = 0;
  let leave = 1;

  // Narrow down the share of the line that is inside the box, one direction at a time.
  for (const [start, end, center, size] of [[from.x, to.x, x, width], [from.y, to.y, y, height]]) {
    const low = center - size / 2 - MARGIN;
    const high = center + size / 2 + MARGIN;
    if (start === end) {
      if (start <= low || start >= high) {
        return false;
      }
      continue;
    }
    const shares = [(low - start) / (end - start), (high - start) / (end - start)];
    enter = Math.max(enter, Math.min(...shares));
    leave = Math.min(leave, Math.max(...shares));
  }

  return enter < leave;
}
