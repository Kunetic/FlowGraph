// The changes you can make to a graph.
// Each one returns a new graph and leaves the old one alone, which makes undo simple.

/**
 * Move a node to a new position.
 * The other nodes in view get their positions saved too, so they do not jump around.
 *
 * @param {object} graph The graph before the move.
 * @param {string} nodeId The node that was dragged.
 * @param {{x: number, y: number}} position Where it was dropped.
 * @param {Map<string, {x: number, y: number}>} viewPositions Where the view's nodes were.
 * @returns {object} The changed graph.
 */
export function moveNode(graph, nodeId, position, viewPositions) {
  const layout = { ...graph.layout };

  // Pin down every node that only had an automatic position.
  for (const [id, { x, y }] of viewPositions) {
    if (!Object.hasOwn(layout, id)) {
      layout[id] = { x, y };
    }
  }

  // Keep anything else saved for this node, such as its z.
  layout[nodeId] = { ...layout[nodeId], x: position.x, y: position.y };

  return { ...graph, layout };
}

/**
 * Change the label of a node or connector. An empty label is removed.
 *
 * @param {object} graph The graph before the change.
 * @param {string} itemId The node or connector to rename.
 * @param {string} label The new text.
 * @returns {object} The changed graph, or the same one if nothing changed.
 */
export function setLabel(graph, itemId, label) {
  const item = findItem(graph, itemId);

  if (item === undefined || (item.label ?? "") === label) {
    return graph;
  }

  const relabel = (other) => {
    if (other.id !== itemId) {
      return other;
    }
    const { label: oldLabel, ...rest } = other;
    return label === "" ? rest : { ...other, label };
  };

  return { ...graph, nodes: graph.nodes.map(relabel), connectors: graph.connectors.map(relabel) };
}

/**
 * Look up a node or connector.
 *
 * @param {object} graph The graph to search.
 * @param {?string} itemId The ID to look for.
 * @returns {object|undefined} The node or connector, if there is one.
 */
export function findItem(graph, itemId) {
  const hasId = (item) => item.id === itemId;

  return graph.nodes.find(hasId) ?? graph.connectors.find(hasId);
}
