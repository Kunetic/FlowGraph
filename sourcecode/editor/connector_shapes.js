// Works out the path of each connector line between node boxes.

const PARALLEL_SPACING = 18;
const LOOP_SIZE = 30;

/** Length of an arrow tip. The line stops this far short of an end that has one. */
export const ARROW_LENGTH = 10;

/**
 * Check whether a connector has an arrow tip at one of its ends.
 *
 * @param {{arrow?: string}} connector
 * @param {"from"|"to"} end
 * @returns {boolean}
 */
export function hasArrow(connector, end) {
  if (connector.arrow === "none") {
    return false;
  }

  return end === "to" || connector.arrow === "both";
}

/**
 * Give every connector an SVG path and a spot for its label.
 * Connectors between the same two nodes are spread out so none of them hides another.
 *
 * @param {object[]} connectors The lines of the view.
 * @param {Map<string, object>} boxes The boxes from placeNodes().
 * @returns {{connector: object, path: string, start: {x: number, y: number},
 *     end: {x: number, y: number}, labelX: number, labelY: number}[]}
 *     start and end are where the line touches its boxes, including any arrow tip.
 */
export function shapeConnectors(connectors, boxes) {
  const pairKey = (connector) => JSON.stringify([connector.from, connector.to].sort());

  // Count how many lines share each pair of nodes.
  const totals = new Map();
  for (const connector of connectors) {
    totals.set(pairKey(connector), (totals.get(pairKey(connector)) ?? 0) + 1);
  }

  // Give each line its own place within its pair.
  const used = new Map();
  const shapes = connectors.map((connector) => {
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

  return shapes;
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

  const first = hasArrow(connector, "from") ? stopShort(start, end) : start;
  const last = hasArrow(connector, "to") ? stopShort(end, start) : end;

  return {
    path: `M ${first.x} ${first.y} L ${last.x} ${last.y}`,
    start,
    end,
    labelX: (start.x + end.x) / 2,
    labelY: (start.y + end.y) / 2,
  };
}

/** Draw a loop on the top edge for a node that connects to itself. */
function shapeLoop(connector, box, index) {
  const size = LOOP_SIZE + index * PARALLEL_SPACING;
  const right = box.x + box.width;
  const start = { x: right - size, y: box.y };
  const end = { x: right, y: box.y + size / 2 };
  const startControl = { x: start.x, y: box.y - size };
  const endControl = { x: right + size, y: end.y - size };

  const first = hasArrow(connector, "from") ? stopShort(start, startControl) : start;
  const last = hasArrow(connector, "to") ? stopShort(end, endControl) : end;

  return {
    path: `M ${first.x} ${first.y} C ${startControl.x} ${startControl.y}, `
      + `${endControl.x} ${endControl.y}, ${last.x} ${last.y}`,
    start,
    end,
    labelX: right,
    labelY: box.y - size * 0.7,
  };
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

/** Find where a line from inside a box toward a target crosses the box's edge. */
function findEdgePoint(box, origin, target) {
  // With many lines, the sideways shift can be wider than the box.
  const x = Math.min(box.x + box.width, Math.max(box.x, origin.x));
  const y = Math.min(box.y + box.height, Math.max(box.y, origin.y));
  const dx = target.x - x;
  const dy = target.y - y;

  // How far along the line each pair of edges is reached.
  const scaleX = dx === 0 ? Infinity : ((dx > 0 ? box.x + box.width : box.x) - x) / dx;
  const scaleY = dy === 0 ? Infinity : ((dy > 0 ? box.y + box.height : box.y) - y) / dy;
  const scale = Math.min(scaleX, scaleY, 1);

  return { x: x + dx * scale, y: y + dy * scale };
}

/** Find the middle of a box. */
function findCenter(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
