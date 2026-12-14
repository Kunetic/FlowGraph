// Scores how neat an arrangement of nodes is. Lower is better.
// A node here is {x, y, width, height} with x and y at its center.
// The numbers follow what a person does by hand: short lines of about the same length,
// flow to the right or down, straight lines, and nothing on top of or across anything.

/** The usual distance between connected nodes. Height counts for more than width. */
export const USUAL_LENGTH = 250;
export const HEIGHT_WEIGHT = 1.6;

const WEIGHTS = { length: 4, backward: 3, slant: 0.4, turn: 1, throughNode: 8, crossing: 3 };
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
 * @returns {number}
 */
export function scoreLine(from, to, isOneWay) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy) || 1;
  const length = Math.hypot(dx, dy * HEIGHT_WEIGHT);
  const stretch = (length - USUAL_LENGTH) / USUAL_LENGTH;
  // Zero for a level or upright line, and most for a diagonal one.
  const slant = Math.min(Math.abs(dx), Math.abs(dy)) / distance;
  const lean = Math.max(dx, dy) / distance;
  const backward = isOneWay ? Math.max(0, FORWARD - lean) : 0;

  return WEIGHTS.length * stretch * stretch + WEIGHTS.slant * slant + WEIGHTS.backward * backward;
}

/** The cost of the flow turning where it passes through a node. Straight on costs nothing. */
export function scoreTurn(from, middle, to) {
  const [inX, inY] = [middle.x - from.x, middle.y - from.y];
  const [outX, outY] = [to.x - middle.x, to.y - middle.y];
  const lengths = Math.hypot(inX, inY) * Math.hypot(outX, outY) || 1;

  return WEIGHTS.turn * (1 - (inX * outX + inY * outY) / lengths);
}

/** The cost of a line running through a node it does not belong to. */
export function scoreThroughNode(from, to, node) {
  return crossesBox(from, to, node) ? WEIGHTS.throughNode : 0;
}

/** The cost of two lines crossing. Each line is [from, to]. */
export function scoreCrossing([a, b], [c, d]) {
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
