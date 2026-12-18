// Works out the path of each connector line between node boxes.
// A line is straight, unless an end has to leave from a given side. Then it is a curve.
// A line with control points is a smooth curve through them.
// A straight line aims at the middles of its boxes, unless an end was given a spot on a side
// that it shares with chosen ends.

import { hasArrow } from "./arrows.js";
import { findAttachPoints, hasChosenSide } from "./attach_points.js";
import { findCenter, findEdgePoint } from "./box_geometry.js";
import { findRoute } from "./curve_route.js";
import { spreadLabels } from "./label_layout.js";

const PARALLEL_SPACING = 18;
const LOOP_SIZE = 30;
// How many straight steps each curve piece is measured in.
const MEASURE_STEPS = 24;

/** Length of an arrow tip. The line stops this far short of an end that has one. */
export const ARROW_LENGTH = 10;

/**
 * Give every connector an SVG path and a spot for its label.
 * Connectors between the same two nodes are spread out so none of them hides another,
 * and labels are kept off each other.
 *
 * @param {object[]} connectors The lines of the view.
 * @param {Map<string, object>} boxes The boxes from placeNodes().
 * @returns {{connector: object, path: string, start: {x: number, y: number},
 *     end: {x: number, y: number}, labelX: number, labelY: number}[]}
 *     start and end are where the line touches its boxes, including any arrow tip.
 */
export function shapeConnectors(connectors, boxes) {
  const pairKey = (connector) => JSON.stringify([connector.from, connector.to].sort());
  const points = findAttachPoints(connectors, boxes);

  // Count how many straight lines and loops share each pair of nodes.
  const totals = new Map();
  const isPaired = (line) => !points.has(line.id) && !hasControlPoints(line);
  for (const connector of connectors.filter(isPaired)) {
    totals.set(pairKey(connector), (totals.get(pairKey(connector)) ?? 0) + 1);
  }

  // Give each line its own place within its pair.
  const used = new Map();
  const shapes = connectors.map((connector) => {
    if (hasControlPoints(connector)) {
      return { connector, ...shapeThroughPoints(connector, boxes, points.get(connector.id)) };
    }
    if (hasChosenSide(connector)) {
      return { connector, ...shapeCurve(connector, boxes, points.get(connector.id)) };
    }
    // Spread ends already keep it apart from lines between the same nodes.
    if (points.has(connector.id)) {
      const ends = points.get(connector.id);
      return { connector, ...shapeSpreadLine(connector, boxes, ends) };
    }

    const key = pairKey(connector);
    const index = used.get(key) ?? 0;
    used.set(key, index + 1);

    const from = boxes.get(connector.from);
    if (connector.from === connector.to) {
      return { connector, ...shapeLoop(connector, from, index) };
    }

    // Both directions must shift the same way, or opposite lines would overlap.
    const direction = connector.from < connector.to ? 1 : -1;
    const shift = (index - (totals.get(key) - 1) / 2) * PARALLEL_SPACING * direction;

    return { connector, ...shapeLine(connector, from, boxes.get(connector.to), shift) };
  });

  return spreadLabels(shapes);
}

/**
 * True if a shown line passes through control points.
 *
 * @param {object} connector A line of the view.
 * @returns {boolean}
 */
export function hasControlPoints(connector) {
  return (connector.via?.length ?? 0) > 0;
}

/**
 * Draw a smooth curve through a line's control points.
 * An end with a chosen side leaves at a right angle to it. Other ends aim at the nearest point.
 */
function shapeThroughPoints(connector, boxes, ends = {}) {
  const { via } = connector;
  const from = boxes.get(connector.from);
  const to = boxes.get(connector.to);
  const start = ends.from ?? findEdgePoint(from, findCenter(from), via[0]);
  const end = ends.to ?? findEdgePoint(to, findCenter(to), via.at(-1));

  // Only a chosen side gives an end its own direction.
  const headings = {
    from: connector.fromSide && ends.from?.normal,
    to: connector.toSide && ends.to?.normal && flip(ends.to.normal),
  };
  const stops = [start, ...via, end];
  const pieces = stops.slice(1).map((stop, index) => joinSmoothly(stops, index, headings));
  const shape = bend(connector, pieces);

  // The label goes halfway along the real length of the line, wherever the points are.
  const pointAt = measureAlong(pieces);
  const middle = pointAt(0.5);

  return { ...shape, labelX: middle.x, labelY: middle.y, pointAt };
}

/**
 * Make a function that finds the spot a share of the way along curve pieces, by their length.
 * Each piece is measured in small straight steps, which is close enough for placing labels.
 */
function measureAlong(pieces) {
  const samples = [{ ...pieces[0].start, distance: 0 }];
  for (const piece of pieces) {
    for (let step = 1; step <= MEASURE_STEPS; step += 1) {
      const point = findPoint([piece], step / MEASURE_STEPS);
      const distance = samples.at(-1).distance + findGap(samples.at(-1), point);
      samples.push({ ...point, distance });
    }
  }
  const total = samples.at(-1).distance;

  // Find the step that holds the spot, and the spot within that step.
  return (share) => {
    const wanted = share * total;
    const found = samples.findIndex((sample) => sample.distance >= wanted);
    const index = found === -1 ? samples.length - 1 : Math.max(1, found);
    const [before, after] = [samples[index - 1], samples[index]];
    const part = (wanted - before.distance) / ((after.distance - before.distance) || 1);

    return { x: before.x + (after.x - before.x) * part, y: before.y + (after.y - before.y) * part };
  };
}

/** The Bezier curve from one stop to the next, bending smoothly through the stops around it. */
function joinSmoothly(stops, index, headings) {
  const start = stops[index];
  const end = stops[index + 1];
  const reach = findGap(start, end) / 3;

  // Inside the line, a stop's direction runs from the stop before it to the stop after it.
  const directionAt = (number) => {
    const isFirst = number === 0;
    const isLast = number === stops.length - 1;
    const heading = isFirst ? headings.from : isLast && headings.to;
    if (heading) {
      return heading;
    }
    return findDirection(stops[isFirst ? 0 : number - 1], stops[isLast ? number : number + 1]);
  };

  const startDirection = directionAt(index);
  const endDirection = directionAt(index + 1);
  return {
    start,
    startControl: { x: start.x + startDirection.x * reach, y: start.y + startDirection.y * reach },
    endControl: { x: end.x - endDirection.x * reach, y: end.y - endDirection.y * reach },
    end,
  };
}

/** The direction from one point to another, one long. */
function findDirection(from, to) {
  const gap = findGap(from, to) || 1;

  return { x: (to.x - from.x) / gap, y: (to.y - from.y) / gap };
}

/** The distance between two points. */
function findGap(from, to) {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** The opposite direction. */
function flip({ x, y }) {
  return { x: -x, y: -y };
}

/** Draw a straight line from the spots given to its ends. An end without one aims at it. */
function shapeSpreadLine(connector, boxes, ends) {
  const from = boxes.get(connector.from);
  const to = boxes.get(connector.to);
  const start = ends.from ?? findEdgePoint(from, findCenter(from), ends.to);
  const end = ends.to ?? findEdgePoint(to, findCenter(to), start);

  return shapeStraight(connector, start, end);
}

/** Draw a straight line between the edges of two boxes, moved sideways by shift. */
function shapeLine(connector, from, to, shift) {
  const fromCenter = findCenter(from);
  const toCenter = findCenter(to);
  const length = Math.hypot(toCenter.x - fromCenter.x, toCenter.y - fromCenter.y) || 1;
  const moveX = (-(toCenter.y - fromCenter.y) / length) * shift;
  const moveY = ((toCenter.x - fromCenter.x) / length) * shift;

  // Move the line sideways first, then cut it off where it meets the boxes.
  const move = (point) => ({ x: point.x + moveX, y: point.y + moveY });
  const start = findEdgePoint(from, move(fromCenter), move(toCenter));
  const end = findEdgePoint(to, move(toCenter), move(fromCenter));

  return shapeStraight(connector, start, end);
}

/** Draw a straight line between two points, with room for its arrow tips. */
function shapeStraight(connector, start, end) {
  const first = hasArrow(connector, "from") ? stopShort(start, end) : start;
  const last = hasArrow(connector, "to") ? stopShort(end, start) : end;

  return {
    path: `M ${first.x} ${first.y} L ${last.x} ${last.y}`,
    start,
    end,
    labelX: (start.x + end.x) / 2,
    labelY: (start.y + end.y) / 2,
    pointAt: (share) => ({
      x: start.x + (end.x - start.x) * share,
      y: start.y + (end.y - start.y) * share,
    }),
  };
}

/** Draw a curve that leaves and arrives at right angles to the sides that were chosen. */
function shapeCurve(connector, boxes, sides) {
  return bend(connector, findRoute(boxes.get(connector.from), boxes.get(connector.to), sides));
}

/** Make the path of a curve in one or more pieces, and find its middle for the label. */
function bend(connector, pieces) {
  const [head, tail] = [pieces[0], pieces.at(-1)];
  const first = hasArrow(connector, "from") ? stopShort(head.start, head.startControl) : head.start;
  const last = hasArrow(connector, "to") ? stopShort(tail.end, tail.endControl) : tail.end;
  const curves = pieces.map((piece) => {
    const end = piece === tail ? last : piece.end;
    return `C ${piece.startControl.x} ${piece.startControl.y}, `
      + `${piece.endControl.x} ${piece.endControl.y}, ${end.x} ${end.y}`;
  });

  const pointAt = (share) => findPoint(pieces, share);
  const middle = pointAt(0.5);

  return {
    path: `M ${first.x} ${first.y} ${curves.join(" ")}`,
    start: head.start,
    end: tail.end,
    labelX: middle.x,
    labelY: middle.y,
    pointAt,
  };
}

/** The spot a share of the way along a curve. Every piece counts as equally long. */
function findPoint(pieces, share) {
  const number = Math.min(pieces.length - 1, Math.floor(share * pieces.length));
  const { start, startControl, endControl, end } = pieces[number];
  const t = share * pieces.length - number;
  const s = 1 - t;
  const along = (axis) => s * s * s * start[axis] + 3 * s * s * t * startControl[axis]
    + 3 * s * t * t * endControl[axis] + t * t * t * end[axis];

  return { x: along("x"), y: along("y") };
}

/** Draw a loop on the top edge for a node that connects to itself. */
function shapeLoop(connector, box, index) {
  const size = LOOP_SIZE + index * PARALLEL_SPACING;
  const right = box.x + box.width;
  const start = { x: right - size, y: box.y };
  const end = { x: right, y: box.y + size / 2 };
  const startControl = { x: start.x, y: box.y - size };
  const endControl = { x: right + size, y: end.y - size };

  const shape = bend(connector, [{ start, startControl, endControl, end }]);

  // The label of a loop stays on its outer corner.
  return { ...shape, labelX: right, labelY: box.y - size * 0.7, pointAt: undefined };
}

/** Pull a line's end back far enough to make room for the arrow tip. */
function stopShort(point, toward) {
  const length = Math.hypot(toward.x - point.x, toward.y - point.y) || 1;
  // A very short line keeps a little length, so the arrow still knows where to point.
  const share = Math.min(ARROW_LENGTH / length, 0.45);

  return {
    x: point.x + (toward.x - point.x) * share,
    y: point.y + (toward.y - point.y) * share,
  };
}
