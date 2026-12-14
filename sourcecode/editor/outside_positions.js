// Where you have put the boxes for nodes outside a level.
// The file keeps them under "outside", by the level and then by the outside node.

/**
 * Remember where an outside node was dragged to on one level.
 *
 * @param {object} graph The graph before the change.
 * @param {string} levelId The node being looked inside.
 * @param {string} nodeId The outside node.
 * @param {{x: number, y: number}} position The top left corner of its box.
 * @returns {object} The changed graph.
 */
export function moveOutsideNode(graph, levelId, nodeId, { x, y }) {
  const level = { ...graph.outside?.[levelId], [nodeId]: { x, y } };

  return { ...graph, outside: { ...graph.outside, [levelId]: level } };
}

/**
 * Drop the saved positions that belong to levels or nodes that are gone.
 *
 * @param {object} graph The graph to tidy.
 * @param {Set<string>} goneIds Nodes that were deleted, or are no longer a level.
 * @returns {object} The tidied graph.
 */
export function forgetOutsidePositions(graph, goneIds) {
  if (graph.outside === undefined) {
    return graph;
  }
  const keep = (entries) => entries.filter(([id]) => !goneIds.has(id));

  const levels = keep(Object.entries(graph.outside))
    .map(([levelId, nodes]) => [levelId, Object.fromEntries(keep(Object.entries(nodes)))]);

  return { ...graph, outside: Object.fromEntries(levels) };
}
