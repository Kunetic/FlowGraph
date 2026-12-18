// Where you have put the boxes for nodes outside a level, and which ones you linked there.
// The file keeps them under "outside", by the level and then by the outside node.
// A box with "link" is shown even when no line leads to its node.

/**
 * Remember where an outside node was dragged to on one level. A link stays a link.
 *
 * @param {object} graph The graph before the change.
 * @param {string} levelId The node being looked inside.
 * @param {string} nodeId The outside node.
 * @param {{x: number, y: number}} position The top left corner of its box.
 * @returns {object} The changed graph.
 */
export function moveOutsideNode(graph, levelId, nodeId, { x, y }) {
  const saved = graph.outside?.[levelId]?.[nodeId];

  return setEntry(graph, levelId, nodeId, saved?.link ? { x, y, link: true } : { x, y });
}

/**
 * Show a node on another level as an outside box, even without lines to it.
 *
 * @param {object} graph The graph before the change.
 * @param {string} levelId The node being looked inside.
 * @param {string} nodeId The node to show there.
 * @param {{x: number, y: number}} position The top left corner of its box.
 * @returns {object} The changed graph.
 */
export function linkOutsideNode(graph, levelId, nodeId, { x, y }) {
  return setEntry(graph, levelId, nodeId, { x, y, link: true });
}

/**
 * Stop showing outside boxes that were linked. Ones that lines lead to stay where they are.
 *
 * @param {object} graph The graph before the change.
 * @param {string} levelId The node being looked inside.
 * @param {string[]} nodeIds The outside nodes.
 * @returns {object} The changed graph.
 */
export function unlinkOutsideNodes(graph, levelId, nodeIds) {
  return nodeIds.reduce((result, nodeId) => {
    const saved = result.outside?.[levelId]?.[nodeId];
    return saved?.link ? setEntry(result, levelId, nodeId, { x: saved.x, y: saved.y }) : result;
  }, graph);
}

/**
 * Check whether a node can be shown as an outside box on a level.
 * The top level shows every node already, as itself or inside the box that holds it.
 *
 * @param {object} graph The graph.
 * @param {?string} levelId The level, or null for the top level.
 * @param {string} nodeId The node.
 * @returns {boolean} False for the top level, a missing node, or one on or inside the level.
 */
export function canLinkHere(graph, levelId, nodeId) {
  const parentOf = new Map(graph.nodes.map((node) => [node.id, node.parent ?? null]));
  if (levelId === null || !parentOf.has(nodeId)) {
    return false;
  }

  // Walk outward from the node. Reaching the level means it is shown here already.
  for (let current = nodeId; current !== null; current = parentOf.get(current) ?? null) {
    if (current === levelId) {
      return false;
    }
  }

  return true;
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

/** Give one outside node on one level a new entry. */
function setEntry(graph, levelId, nodeId, entry) {
  const level = { ...graph.outside?.[levelId], [nodeId]: entry };

  return { ...graph, outside: { ...graph.outside, [levelId]: level } };
}
