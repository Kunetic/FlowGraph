// Adds a clip to a graph.
// Everything pasted gets a new ID, so pasting never changes what is already there.
// Links to outside nodes are added too, when pasting into the file they came from.

import { findFreeId, pinPositions } from "./graph_edits.js";
import { canLinkHere, linkOutsideNode } from "./outside_positions.js";
import { findStubId } from "./view_builder.js";

const NODE_WIDTH = 120;
const NODE_HEIGHT = 48;
const ENDS = ["from", "to"];

/**
 * Find the middle of what a clip shows on its top level.
 *
 * @param {object} clip
 * @returns {{x: number, y: number}}
 */
export function findClipCenter(clip) {
  const ids = new Set(clip.nodes.map((node) => node.id));
  const corners = [];

  // Count the top nodes with their size, and the ends of the other lines.
  for (const node of clip.nodes.filter((item) => !ids.has(item.parent))) {
    const { x = 0, y = 0, width = NODE_WIDTH, height = NODE_HEIGHT } = clip.layout[node.id] ?? {};
    corners.push({ x, y }, { x: x + width, y: y + height });
  }
  for (const line of clip.connectors.filter((item) => !ids.has(item.parent))) {
    corners.push(...Object.values(clip.layout[line.id] ?? {}));
  }
  for (const { x, y } of clip.links ?? []) {
    corners.push({ x, y }, { x: x + NODE_WIDTH, y: y + NODE_HEIGHT });
  }

  const middle = (values) => (values.length > 0
    ? (Math.min(...values) + Math.max(...values)) / 2
    : 0);

  return { x: middle(corners.map((c) => c.x)), y: middle(corners.map((c) => c.y)) };
}

/**
 * Add a clip to a graph. Everything gets a new ID.
 *
 * @param {object} graph The graph before the change.
 * @param {object} clip From makeClip() or parseClip().
 * @param {{source: string, level: ?string, offset: {x: number, y: number},
 *     viewPositions: Map<string, {x: number, y: number}>, outsideIds?: string[]}} where
 *     The open file's name, the level to paste on, how far to move the clip, where the view's
 *     nodes are, and the outside nodes that already have a stub on that level.
 * @returns {{graph: object, ids: string[]}} The changed graph, and what to select.
 */
export function pasteClip(graph, clip, where) {
  const added = {
    graph: { ...graph, layout: pinPositions(graph.layout, where.viewPositions) },
    ids: [],
    newIds: new Map(),
  };
  pasteNodes(added, clip, where);
  const linkedIds = pasteLinks(added, clip, where);

  // A line may stay attached to a node that was not copied, if it is right here,
  // or outside with a stub here: linked by the clip or shown already.
  const isSameFile = clip.source === where.source;
  const isOutside = (id) => isSameFile
    && (linkedIds.has(id) || (where.outsideIds ?? []).includes(id));
  const isHere = (id) => isOutside(id) || (isSameFile && graph.nodes.some(
    (node) => node.id === id && (node.parent ?? null) === where.level,
  ));
  for (const line of clip.connectors) {
    pasteLine(added, clip, line, { ...where, isHere, isOutside });
  }

  return { graph: added.graph, ids: added.ids };
}

/** Add the clip's nodes under new IDs. */
function pasteNodes(added, clip, { level, offset }) {
  // Give out all the IDs first, so nodes can point at each other.
  const fresh = [];
  for (const node of clip.nodes) {
    const id = findFreeId({ ...added.graph, nodes: [...added.graph.nodes, ...fresh] }, "n");
    added.newIds.set(node.id, id);
    fresh.push({ id });
  }

  for (const node of clip.nodes) {
    const id = added.newIds.get(node.id);
    const isRoot = !added.newIds.has(node.parent);
    const parent = isRoot ? level : added.newIds.get(node.parent);
    added.graph.nodes = [...added.graph.nodes, placeInside(node, id, parent)];

    // Only the top nodes move. Their contents are placed relative to them.
    const saved = clip.layout[node.id];
    if (saved !== undefined) {
      added.graph.layout[id] = isRoot ? { ...saved, ...shift(saved, offset) } : saved;
    }
    if (isRoot) {
      added.ids.push(id);
    }
  }
}

/** Link the clip's outside nodes to the level, if they are in this file. Gives their IDs. */
function pasteLinks(added, clip, { source, level, offset }) {
  const links = clip.source === source ? clip.links ?? [] : [];
  const linkable = links.filter(({ nodeId }) => canLinkHere(added.graph, level, nodeId));

  for (const { nodeId, x, y } of linkable) {
    added.graph = linkOutsideNode(added.graph, level, nodeId, shift({ x, y }, offset));
    added.ids.push(findStubId(nodeId));
  }

  return new Set(linkable.map((link) => link.nodeId));
}

/** A copy of a node with a new ID and parent. */
function placeInside(node, id, parent) {
  const { parent: oldParent, ...rest } = node;

  return parent === null ? { ...rest, id } : { ...rest, id, parent };
}

/** A point moved by an offset. */
function shift(point, offset) {
  return { x: point.x + offset.x, y: point.y + offset.y };
}

/** Add one line of the clip. */
function pasteLine(added, clip, line, where) {
  const id = findFreeId(added.graph, "c");
  const attachedTo = clip.nodes.find((node) => node.id === (line.from ?? line.to));
  const home = line.parent ?? attachedTo?.parent;
  const isInside = added.newIds.has(home);
  const copy = attachEnds({ ...line, id }, added.newIds, where);
  const freeEnds = ENDS.filter((end) => copy[end] === undefined);

  // Free ends need their points, and the line needs to say which level it is on.
  const offset = isInside ? { x: 0, y: 0 } : where.offset;
  if (freeEnds.length > 0) {
    copy.parent = isInside ? added.newIds.get(home) : where.level;
    placeFreeEnds(added, id, freeEnds, { points: clip.layout[line.id], offset });
  }

  // Control points move along with the rest of the clip.
  const via = clip.layout[line.id]?.via ?? [];
  if (via.length > 0) {
    const moved = via.map((stop) => shift(stop, offset));
    added.graph.layout[id] = { ...added.graph.layout[id], via: moved };
  }

  if (!isInside) {
    added.ids.push(id);
  }
  added.graph.connectors = [...added.graph.connectors, copy];
}

/** Attach each end to the copied node, or to the original if it is here. Else leave it free. */
function attachEnds(line, newIds, { isHere, isOutside }) {
  const { parent, from, to, ...copy } = line;
  const found = (oldId) => newIds.get(oldId) ?? (isHere(oldId) ? oldId : undefined);

  // A line between two stubs would not be on this level, so its head end comes loose.
  const isBetweenStubs = [from, to].every((oldId) => !newIds.has(oldId) && isOutside(oldId));
  const nodeIds = { from: found(from), to: isBetweenStubs ? undefined : found(to) };

  for (const end of ENDS) {
    const nodeId = nodeIds[end];
    if (nodeId !== undefined) {
      copy[end] = nodeId;
    } else {
      delete copy[`${end}Side`];
    }
  }

  return copy;
}

/** Save where the free ends of a pasted line are. */
function placeFreeEnds(added, id, freeEnds, { points, offset }) {
  const placed = freeEnds.filter((end) => points?.[end] !== undefined);

  if (placed.length > 0) {
    added.graph.layout[id] = Object.fromEntries(
      placed.map((end) => [end, shift(points[end], offset)]),
    );
  }
}
