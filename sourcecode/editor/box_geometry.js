// Small calculations on the boxes of a view.

/**
 * Find the middle of a box.
 *
 * @param {{x: number, y: number, width: number, height: number}} box
 * @returns {{x: number, y: number}}
 */
export function findCenter(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Find the side of a box that a line from its middle toward a target leaves through.
 *
 * @param {{x: number, y: number, width: number, height: number}} box
 * @param {{x: number, y: number}} target Where the line heads.
 * @returns {"top"|"right"|"bottom"|"left"}
 */
export function findSide(box, target) {
  const { x, y } = findCenter(box);
  const dx = target.x - x;
  const dy = target.y - y;

  // Compare the slope of the line with the slope of the box's corner.
  if (Math.abs(dx) * box.height > Math.abs(dy) * box.width) {
    return dx > 0 ? "right" : "left";
  }

  return dy > 0 ? "bottom" : "top";
}

/**
 * Find where a line from inside a box toward a target crosses the box's edge.
 *
 * @param {{x: number, y: number, width: number, height: number}} box
 * @param {{x: number, y: number}} origin Where the line starts, inside the box.
 * @param {{x: number, y: number}} target Where it heads.
 * @returns {{x: number, y: number}}
 */
export function findEdgePoint(box, origin, target) {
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
