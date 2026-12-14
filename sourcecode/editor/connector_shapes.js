// Works out the path of each connector line between node boxes.

const PARALLEL_SPACING = 18;
const LOOP_SIZE = 30;

/**
 * Give every connector an SVG path and a spot for its label.
 * Connectors between the same two nodes are spread out so none of them hides another.
 *
 * @param {object[]} connectors The graph's connectors.
 * @param {Map<string, object>} boxes The node boxes from placeNodes().
 * @returns {{connector: object, path: string, labelX: number, labelY: number}[]}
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
      return { connector, ...shapeLoop(from, index) };
    }

    // Both directions must shift the same way, or opposite lines would overlap.
    const direction = connector.from < connector.to ? 1 : -1;
    const shift = (index - (totals.get(key) - 1) / 2) * PARALLEL_SPACING * direction;

    return { connector, ...shapeLine(from, boxes.get(connector.to), shift) };
  });

  return shapes;
}

/** Draw a straight line between the edges of two boxes, moved sideways by shift. */
function shapeLine(from, to, shift) {
  const [start, end] = findEndPoints(from, to);
  const length = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const moveX = (-(end.y - start.y) / length) * shift;
  const moveY = ((end.x - start.x) / length) * shift;

  return {
    path: `M ${start.x + moveX} ${start.y + moveY} L ${end.x + moveX} ${end.y + moveY}`,
    labelX: (start.x + end.x) / 2 + moveX,
    labelY: (start.y + end.y) / 2 + moveY,
  };
}

/** Draw a loop on the top edge for a node that connects to itself. */
function shapeLoop(box, index) {
  const size = LOOP_SIZE + index * PARALLEL_SPACING;
  const right = box.x + box.width;
  const startX = right - size;
  const endY = box.y + size / 2;

  return {
    path: `M ${startX} ${box.y} C ${startX} ${box.y - size}, `
      + `${right + size} ${endY - size}, ${right} ${endY}`,
    labelX: right,
    labelY: box.y - size * 0.7,
  };
}

/** Choose where a line leaves one box and reaches the other. */
function findEndPoints(from, to) {
  if (contains(from, to)) {
    return findInnerPoints(to, from).reverse();
  }
  if (contains(to, from)) {
    return findInnerPoints(from, to);
  }

  return [findEdgePoint(from, findCenter(to)), findEdgePoint(to, findCenter(from))];
}

/** Join a box to the closest side of the box around it. */
function findInnerPoints(inner, outer) {
  const center = findCenter(inner);
  const sides = [
    [{ x: inner.x, y: center.y }, { x: outer.x, y: center.y }],
    [{ x: inner.x + inner.width, y: center.y }, { x: outer.x + outer.width, y: center.y }],
    [{ x: center.x, y: inner.y + inner.height }, { x: center.x, y: outer.y + outer.height }],
  ];
  const gap = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);

  return sides.sort((first, second) => gap(first) - gap(second))[0];
}

/** Find where the line from a box's center toward a target crosses its edge. */
function findEdgePoint(box, target) {
  const center = findCenter(box);
  const dx = target.x - center.x;
  const dy = target.y - center.y;

  // Shrink the line until it just reaches the nearest edge.
  const scaleX = dx === 0 ? Infinity : box.width / 2 / Math.abs(dx);
  const scaleY = dy === 0 ? Infinity : box.height / 2 / Math.abs(dy);
  const scale = Math.min(scaleX, scaleY, 1);

  return { x: center.x + dx * scale, y: center.y + dy * scale };
}

/** Find the middle of a box. */
function findCenter(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Check if one box lies completely inside another. */
function contains(outer, inner) {
  return inner.x >= outer.x && inner.y >= outer.y
    && inner.x + inner.width <= outer.x + outer.width
    && inner.y + inner.height <= outer.y + outer.height;
}
