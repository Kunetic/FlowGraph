// Changes to what is inside what: moving nodes into and out of other nodes.
// Each one returns a new graph and leaves the old one alone.

import { findContents, pinPositions } from "./graph_edits.js";

const NODE_HEIGHT = 48;
const NODE_GAP = 60;

/**
 * Give a node a graph of its own, which starts out empty.
 *
 * @param {object} graph The graph before the change.
 * @param {string} nodeId The node.
 * @returns {object} The changed graph, or the same one if it was nested already.
 */
export function makeNested(graph, nodeId) {
  const node = graph.nodes.find((item) => item.id === nodeId);
  if (node === undefined || node.nested === true) {
    return graph;
  }
  const nodes = graph.nodes.map((item) => (item === node ? { ...node, nested: true } : item));

  return { ...graph, nodes };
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
  return moveNodesIntoNode(graph, [nodeId], parentId, viewPositions);
}

/**
 * Move several nodes from one level into a node, keeping how they are arranged.
 *
 * @param {object} graph The graph before the change.
 * @param {string[]} nodeIds The nodes to move. They share a parent.
 * @param {?string} parentId The new surrounding node, or null for the top level.
 * @param {Map<string, {x: number, y: number}>} viewPositions Where the view's nodes were.
 * @returns {object} The changed graph, or the same one if nothing could move.
 */
export function moveNodesIntoNode(graph, nodeIds, parentId, viewPositions) {
  const canMove = (node) => nodeIds.includes(node.id)
    && (node.parent ?? null) !== parentId
    && parentId !== node.id && !findContents(graph, node.id).includes(parentId);
  const moving = graph.nodes.filter(canMove);
  if (moving.length === 0) {
    return graph;
  }

  const layout = arrangeAt(graph, moving, findSpotInside(graph, parentId), viewPositions);

  // The new surrounding node is nested now. The old ones stay nested, even if now empty.
  const nestedIds = new Set([parentId, ...moving.map((node) => node.parent)]);
  const nodes = graph.nodes.map((node) => {
    if (moving.includes(node)) {
      const { parent, ...rest } = node;
      return parentId === null ? rest : { ...rest, parent: parentId };
    }
    return nestedIds.has(node.id) ? { ...node, nested: true } : node;
  });

  return moving.reduce(
    (result, node) => moveLooseLines(result, node.id, parentId),
    { ...graph, nodes, layout },
  );
}

/** Give moved nodes positions at a new spot, in the same arrangement as before. */
function arrangeAt(graph, moving, spot, viewPositions) {
  const layout = pinPositions(graph.layout, viewPositions);
  const places = moving.map((node) => layout[node.id] ?? { x: 0, y: 0 });
  const left = Math.min(...places.map((place) => place.x));
  const top = Math.min(...places.map((place) => place.y));

  moving.forEach((node, index) => {
    const x = spot.x + places[index].x - left;
    const y = spot.y + places[index].y - top;
    layout[node.id] = { ...layout[node.id], x, y };
  });

  return layout;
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
