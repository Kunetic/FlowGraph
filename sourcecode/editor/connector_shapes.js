// Works out the path of each connector line between node boxes.

const PARALLEL_SPACING = 18;
const LOOP_SIZE = 30;

/**
 * Give every connector an SVG path and a spot for its label.
 * Connectors between the same two nodes are spread out so none of them hides another.
 *
 * @param {object[]} connectors The lines of the view.
 * @param {Map<string, object>} boxes The boxes from placeNodes().
 * @returns {{connector: object, path: string, start: {x: number, y: number},
 *     end: {x: number, y: number}, labelX: number, labelY: number}[]}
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
  const start = findEdgePoint(from, findCenter(to));
  const end = findEdgePoint(to, findCenter(from));
  const length = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const moveX = (-(end.y - start.y) / length) * shift;
  const moveY = ((end.x - start.x) / length) * shift;

  const move = (point) => ({ x: point.x + moveX, y: point.y + moveY });
  const [first, last] = [move(start), move(end)];

  return {
    path: `M ${first.x} ${first.y} L ${last.x} ${last.y}`,
    start: first,
    end: last,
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
    start: { x: startX, y: box.y },
    end: { x: right, y: endY },
    labelX: right,
    labelY: box.y - size * 0.7,
  };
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
