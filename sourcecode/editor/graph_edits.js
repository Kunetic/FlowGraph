// The changes you can make to a graph.
// Each one returns a new graph and leaves the old one alone, which makes undo simple.

const NODE_HEIGHT = 48;
const NODE_GAP = 60;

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
  const layout = pinPositions(graph.layout, viewPositions);

  // Keep anything else saved for this node, such as its z.
  layout[nodeId] = { ...layout[nodeId], x: position.x, y: position.y };

  return { ...graph, layout };
}

/**
 * Give a node a new size. Dragging the left or top edge also moves it.
 *
 * @param {object} graph The graph before the change.
 * @param {string} nodeId The node that was resized.
 * @param {{x: number, y: number, width: number, height: number}} rectangle Its new place.
 * @param {Map<string, {x: number, y: number}>} viewPositions Where the view's nodes were.
 * @returns {object} The changed graph.
 */
export function resizeNode(graph, nodeId, rectangle, viewPositions) {
  const layout = pinPositions(graph.layout, viewPositions);
  layout[nodeId] = { ...layout[nodeId], ...rectangle };

  return { ...graph, layout };
}

/**
 * Move a node into another node, or out to a level further up.
 * Its contents and lines go with it.
 *
 * @param {object} graph The graph before the change.
 * @param {string} nodeId The node to move.
 * @param {?string} parentId The new surrounding node, or null for the top level.
 * @param {Map<string, {x: number, y: number}>} viewPositions Where the view's nodes were.
 * @returns {object} The changed graph, or the same one if the move is not possible.
 */
export function moveIntoNode(graph, nodeId, parentId, viewPositions) {
  const node = graph.nodes.find((item) => item.id === nodeId);
  const isInsideItself = parentId === nodeId || findContents(graph, nodeId).includes(parentId);
  if (node === undefined || isInsideItself || (node.parent ?? null) === parentId) {
    return graph;
  }

  const layout = pinPositions(graph.layout, viewPositions);
  layout[nodeId] = { ...layout[nodeId], ...findSpotInside(graph, parentId) };

  const { parent, ...rest } = node;
  const changed = parentId === null ? rest : { ...rest, parent: parentId };
  const nodes = graph.nodes.map((item) => (item === node ? changed : item));

  return moveLooseLines({ ...graph, nodes, layout }, nodeId, parentId);
}

/**
 * Choose a free spot on a level, below everything that has a saved position there.
 *
 * @param {object} graph The graph to look in.
 * @param {?string} parentId The level, null for the top.
 * @returns {{x: number, y: number}} A position for a new arrival.
 */
export function findSpotInside(graph, parentId) {
  const saved = graph.nodes
    .filter((node) => (node.parent ?? null) === parentId)
    .map((node) => graph.layout?.[node.id])
    .filter((position) => position !== undefined);

  if (saved.length === 0) {
    return { x: 0, y: 0 };
  }
  const bottoms = saved.map((position) => position.y + (position.height ?? NODE_HEIGHT));

  return { x: Math.min(...saved.map((p) => p.x)), y: Math.max(...bottoms) + NODE_GAP };
}

/**
 * Add an empty node.
 *
 * @param {object} graph The graph before the change.
 * @param {{parentId: ?string, position: {x: number, y: number},
 *     viewPositions: Map<string, {x: number, y: number}>}} where
 * @returns {{graph: object, id: string}} The changed graph and the new node's ID.
 */
export function addNode(graph, { parentId, position, viewPositions }) {
  const id = findFreeId(graph, "n");
  const node = parentId === null ? { id } : { id, parent: parentId };
  const layout = { ...pinPositions(graph.layout, viewPositions), [id]: { ...position } };

  return { graph: { ...graph, nodes: [...graph.nodes, node], layout }, id };
}

/**
 * Add a line. Each end is either {nodeId} or a free {point}.
 *
 * @param {object} graph The graph before the change.
 * @param {{parentId: ?string, from: object, to: object}} ends
 * @returns {{graph: object, id: string}} The changed graph and the new line's ID.
 */
export function addConnector(graph, { parentId, from, to }) {
  const id = findFreeId(graph, "c");
  const empty = { ...graph, connectors: [...graph.connectors, { id }] };
  const started = setEnd(empty, id, "from", from, parentId);

  return { graph: setEnd(started, id, "to", to, parentId), id };
}

/**
 * Attach a line end to a node, or leave it free at a point.
 *
 * @param {object} graph The graph before the change.
 * @param {string} connectorId The line to change.
 * @param {"from"|"to"} end Which end.
 * @param {{nodeId?: string, point?: {x: number, y: number}}} target Where it goes.
 * @param {?string} viewId The level you are looking at.
 * @param {object} [shown] Where free ends are on screen, so the other one does not jump.
 * @returns {object} The changed graph, or the same one if nothing changed.
 */
export function setEnd(graph, connectorId, end, target, viewId, shown = {}) {
  const original = graph.connectors.find((item) => item.id === connectorId);
  const connector = { ...original };
  const points = { ...graph.layout?.[connectorId] };

  // A node ID and a free point replace each other.
  if (target.nodeId !== undefined) {
    connector[end] = target.nodeId;
    delete points[end];
  } else {
    delete connector[end];
    points[end] = { x: target.point.x, y: target.point.y };
  }
  settleFreeEnds(connector, points, viewId, shown);

  return storeConnector(graph, original, connector, points);
}

/**
 * Delete a line, or a node with everything inside it and the lines attached to those.
 *
 * @param {object} graph The graph before the change.
 * @param {string} itemId The node or line to delete.
 * @returns {object} The changed graph.
 */
export function deleteItem(graph, itemId) {
  const removed = new Set([itemId, ...findContents(graph, itemId)]);
  const isAttached = (line) => [line.id, line.from, line.to, line.parent]
    .some((id) => removed.has(id));

  const nodes = graph.nodes.filter((node) => !removed.has(node.id));
  const connectors = graph.connectors.filter((line) => !isAttached(line));

  // Forget the positions of everything that is gone.
  const kept = new Set([...nodes, ...connectors].map((item) => item.id));
  const layout = Object.fromEntries(
    Object.entries(graph.layout ?? {}).filter(([id]) => kept.has(id)),
  );

  return { ...graph, nodes, connectors, layout };
}

/**
 * List every node inside a node, at any depth.
 *
 * @param {object} graph The graph to search.
 * @param {string} nodeId The outer node.
 * @returns {string[]} The IDs of the nodes inside.
 */
export function findContents(graph, nodeId) {
  const children = graph.nodes.filter((node) => node.parent === nodeId).map((node) => node.id);

  return children.flatMap((id) => [id, ...findContents(graph, id)]);
}

/** Lines with a free end follow their node to its new level. */
function moveLooseLines(graph, nodeId, parentId) {
  const isLooseHere = (line) => (line.from === nodeId || line.to === nodeId)
    && (line.from === undefined || line.to === undefined);
  const layout = { ...graph.layout };

  // Their free ends get a fresh spot next to the node.
  const connectors = graph.connectors.map((line) => {
    if (!isLooseHere(line)) {
      return line;
    }
    delete layout[line.id];
    return { ...line, parent: parentId };
  });

  return { ...graph, connectors, layout };
}

/** Save the current position of every node that only had an automatic one. */
function pinPositions(layout, viewPositions) {
  const pinned = { ...layout };

  for (const [id, { x, y }] of viewPositions) {
    if (!Object.hasOwn(pinned, id)) {
      pinned[id] = { x, y };
    }
  }

  return pinned;
}

/** Give a line with a free end a level. A fully attached line needs none. */
function settleFreeEnds(connector, points, viewId, shown) {
  const freeEnds = ["from", "to"].filter((name) => connector[name] === undefined);

  if (freeEnds.length === 0) {
    delete connector.parent;
    return;
  }

  connector.parent = viewId;
  for (const name of freeEnds) {
    if (points[name] === undefined && shown[name] !== undefined) {
      points[name] = { x: shown[name].x, y: shown[name].y };
    }
  }
}

/** Put a changed line and its points back into the graph. */
function storeConnector(graph, original, connector, points) {
  const before = JSON.stringify([original, graph.layout?.[original.id] ?? {}]);
  if (before === JSON.stringify([connector, points])) {
    return graph;
  }

  const layout = { ...graph.layout, [connector.id]: points };
  if (Object.keys(points).length === 0) {
    delete layout[connector.id];
  }
  const connectors = graph.connectors.map((item) => (item === original ? connector : item));

  return { ...graph, connectors, layout };
}

/** Make an ID that no node or line uses yet. */
function findFreeId(graph, prefix) {
  const used = new Set([...graph.nodes, ...graph.connectors].map((item) => item.id));
  let number = 1;

  while (used.has(`${prefix}${number}`)) {
    number += 1;
  }

  return `${prefix}${number}`;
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
