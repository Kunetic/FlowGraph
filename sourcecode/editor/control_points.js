// Control points: spots that a line passes through on its way, in order.
// They are kept in the layout entry of the line, under "via", in the coordinates of the
// level the line is drawn on.

/**
 * Find where a new control point goes among a line's points, so the line keeps its course.
 *
 * @param {{x: number, y: number}[]} stops The line's start, its control points and its end.
 * @param {{x: number, y: number}} point The new point.
 * @returns {number} Its place in the list of control points.
 */
export function findInsertIndex(stops, point) {
  const distances = stops.slice(1)
    .map((stop, index) => findSegmentDistance(stops[index], stop, point));

  return distances.indexOf(Math.min(...distances));
}

/**
 * Add a control point to a line.
 *
 * @param {object} graph The graph before the change.
 * @param {string} lineId The line.
 * @param {number} index Its place in the list of control points.
 * @param {{x: number, y: number}} point Where it is.
 * @returns {object} The changed graph.
 */
export function addControlPoint(graph, lineId, index, point) {
  const via = [...listControlPoints(graph, lineId)];
  via.splice(index, 0, roundPoint(point));

  return setVia(graph, lineId, via);
}

/**
 * Move one control point of a line.
 *
 * @param {object} graph The graph before the change.
 * @param {string} lineId The line.
 * @param {number} index Which control point.
 * @param {{x: number, y: number}} point Where it goes.
 * @returns {object} The changed graph.
 */
export function moveControlPoint(graph, lineId, index, point) {
  const via = listControlPoints(graph, lineId)
    .map((stop, number) => (number === index ? roundPoint(point) : stop));

  return setVia(graph, lineId, via);
}

/**
 * Take one control point off a line.
 *
 * @param {object} graph The graph before the change.
 * @param {string} lineId The line.
 * @param {number} index Which control point.
 * @returns {object} The changed graph.
 */
export function removeControlPoint(graph, lineId, index) {
  const via = listControlPoints(graph, lineId).filter((stop, number) => number !== index);

  return setVia(graph, lineId, via);
}

/**
 * Take all control points off some lines.
 *
 * @param {object} graph The graph before the change.
 * @param {string[]} lineIds The lines.
 * @returns {object} The changed graph.
 */
export function straightenLines(graph, lineIds) {
  return lineIds.reduce((result, lineId) => setVia(result, lineId, []), graph);
}

/**
 * Move the control points of some lines by the same distance, such as along with their nodes.
 *
 * @param {object} graph The graph before the change.
 * @param {string[]} lineIds The lines.
 * @param {{x: number, y: number}} distance How far to move them.
 * @returns {object} The changed graph.
 */
export function shiftControlPoints(graph, lineIds, { x, y }) {
  const shift = (stop) => roundPoint({ x: stop.x + x, y: stop.y + y });

  return lineIds.reduce((result, lineId) => (
    setVia(result, lineId, listControlPoints(result, lineId).map(shift))
  ), graph);
}

/**
 * The control points of a line.
 *
 * @param {object} graph The graph.
 * @param {string} lineId The line.
 * @returns {{x: number, y: number}[]} In order, or an empty list.
 */
export function listControlPoints(graph, lineId) {
  return graph.layout?.[lineId]?.via ?? [];
}

/** Save the control points of a line. Without any, the field goes, and so does an empty entry. */
function setVia(graph, lineId, via) {
  const entry = { ...graph.layout?.[lineId], via };
  if (via.length === 0) {
    delete entry.via;
  }

  const layout = { ...graph.layout, [lineId]: entry };
  if (Object.keys(entry).length === 0) {
    delete layout[lineId];
  }

  return { ...graph, layout };
}

/** How far a point is from the nearest spot on a straight piece between two points. */
function findSegmentDistance(start, end, point) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;

  // How far along the piece the nearest spot is, from 0 at the start to 1 at the end.
  const along = ((point.x - start.x) * dx + (point.y - start.y) * dy) / (lengthSquared || 1);
  const share = Math.min(1, Math.max(0, along));

  return Math.hypot(point.x - (start.x + dx * share), point.y - (start.y + dy * share));
}

/** A point on whole pixels. */
function roundPoint({ x, y }) {
  return { x: Math.round(x), y: Math.round(y) };
}
