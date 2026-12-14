// Loops of nodes look best as even shapes: a triangle, a diamond, a pentagon and so on.
// This finds the loops, scores how even they are, and offers places that make one even.
// Which way the arrows point does not matter here.

// Loops with more nodes than this are left alone.
const LARGEST = 8;
const WEIGHTS = { side: 6, corner: 1.2, tilt: 1.5, inside: 4 };
// A corner this far off, in degrees, costs the whole corner weight.
const CORNER_STEP = 45;
// The shapes offered are as wide as tall, or a bit wider, as nodes are.
const STRETCHES = [1, 1.25];

/**
 * Find the smallest loop through each line.
 *
 * @param {{from: object, to: object}[]} lines
 * @returns {object[][]} Each loop as its nodes, in the order you pass them.
 */
export function findRings(lines) {
  const neighbours = new Map();
  for (const { from, to } of lines) {
    neighbours.set(from, (neighbours.get(from) ?? new Set()).add(to));
    neighbours.set(to, (neighbours.get(to) ?? new Set()).add(from));
  }

  const rings = new Map();
  const numbers = new Map([...neighbours.keys()].map((node, index) => [node, index]));
  for (const { from, to } of lines) {
    const ring = findWayRound(from, to, neighbours);
    if (ring !== null) {
      const key = ring.map((node) => numbers.get(node)).sort((a, b) => a - b).join();
      rings.set(key, ring);
    }
  }

  return [...rings.values()];
}

/** The shortest way from one end of a line to the other without using that line. */
function findWayRound(start, goal, neighbours) {
  const paths = [[start]];
  const seen = new Set([start]);

  for (const path of paths) {
    for (const next of neighbours.get(path.at(-1))) {
      const isTheLine = next === goal && path.length === 1;
      if (next === goal && !isTheLine) {
        return [...path, goal];
      }
      if (!isTheLine && !seen.has(next) && path.length < LARGEST - 1) {
        seen.add(next);
        paths.push([...path, next]);
      }
    }
  }

  return null;
}

/** The cost of a loop with uneven sides or corners. An even shape costs nothing. */
export function scoreRing(ring) {
  const sides = ring.map((node, index) => {
    const next = ring[(index + 1) % ring.length];
    return Math.hypot(next.x - node.x, next.y - node.y);
  });
  const usual = sides.reduce((sum, side) => sum + side, 0) / sides.length || 1;
  const ideal = 180 - 360 / ring.length;
  const corners = ring.map((node, index) => (
    findCorner(ring.at(index - 1), node, ring[(index + 1) % ring.length])
  ));

  return sides.reduce((sum, side) => sum + WEIGHTS.side * ((side - usual) / usual) ** 2, 0)
    + corners.reduce((sum, corner) => (
      sum + (WEIGHTS.corner * Math.abs(corner - ideal)) / CORNER_STEP
    ), 0) + scoreTilt(ring);
}

/** The cost of a loop that stands askew: nodes across from each other should line up. */
function scoreTilt(ring) {
  // An odd number of nodes has none across from each other.
  if (ring.length % 2 !== 0) {
    return 0;
  }
  const half = ring.length / 2;

  return ring.slice(0, half).reduce((sum, node, index) => {
    const across = ring[index + half];
    const [dx, dy] = [Math.abs(across.x - node.x), Math.abs(across.y - node.y)];
    // Zero when level or upright, and most at 45 degrees.
    return sum + (WEIGHTS.tilt * Math.min(dx, dy)) / (Math.max(dx, dy) || 1);
  }, 0);
}

/** The cost of a node that stands inside a loop it does not belong to. */
export function scoreInside(node, ring) {
  if (ring.includes(node)) {
    return 0;
  }
  // A point is inside if a ray from it crosses the outline an odd number of times.
  const isInside = ring.reduce((inside, a, index) => {
    const b = ring[(index + 1) % ring.length];
    const isCrossed = (a.y > node.y) !== (b.y > node.y)
      && node.x < a.x + ((node.y - a.y) / (b.y - a.y)) * (b.x - a.x);
    return isCrossed ? !inside : inside;
  }, false);

  return isInside ? WEIGHTS.inside : 0;
}

/** The angle at a node between its two neighbours, in degrees from 0 to 180. */
export function findCorner(a, node, b) {
  const [ax, ay] = [a.x - node.x, a.y - node.y];
  const [bx, by] = [b.x - node.x, b.y - node.y];

  return (Math.atan2(Math.abs(ax * by - ay * bx), ax * bx + ay * by) * 180) / Math.PI;
}

/**
 * Ways to set a whole loop out as an even shape around where it is now.
 *
 * @param {object[]} ring The nodes of the loop, in order.
 * @param {number} side The length of each side.
 * @returns {[object, {x: number, y: number}][][]} Moves: a new place for every node.
 */
export function findRingShapes(ring, side) {
  const count = ring.length;
  const radius = side / (2 * Math.sin(Math.PI / count));
  const middle = (axis) => ring.reduce((sum, node) => sum + node[axis], 0) / count;
  const center = { x: middle("x"), y: middle("y") };
  // A corner at the top, or a flat top, going either way round, with any node first.
  const starts = ring.flatMap((node, first) => (
    [0, 0.5].flatMap((half) => [1, -1].map((way) => ({ first, half, way })))
  ));

  return starts.flatMap(({ first, half, way }) => STRETCHES.map((stretch) => (
    ring.map((node, index) => {
      const step = way * (index - first) + half;
      const turn = (step / count) * 2 * Math.PI - Math.PI / 2;
      return [node, {
        x: Math.round(center.x + Math.cos(turn) * radius * stretch),
        y: Math.round(center.y + Math.sin(turn) * radius),
      }];
    })
  )));
}
