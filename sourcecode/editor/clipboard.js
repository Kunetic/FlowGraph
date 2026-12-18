// Turns a selection into a "clip", and reads a clip back from text.
// A clip is a small piece of a graph. It travels on the system clipboard as JSON text,
// so it can be pasted into another file, another tab or a chat.
// Selected outside nodes go along as "links": the node they stand for, and where they were.

import { findContents } from "./graph_edits.js";

const CLIP_MARK = "clip";
const GRAPH_VERSION = 1;
const ENDS = ["from", "to"];

/**
 * Collect the selected nodes, everything inside them, and the lines that belong to them.
 *
 * @param {object} graph The graph to copy from.
 * @param {Set<string>} selectedIds The selected nodes and lines.
 * @param {{source: string, level: ?string, places: Map<string, {x: number, y: number}>,
 *     ends: Map<string, {from: object, to: object}>,
 *     links?: {nodeId: string, x: number, y: number}[]}} shown The file name, the level being
 *     viewed, where its nodes are, where its line ends are, and the selected outside nodes.
 * @returns {object} The clip.
 */
export function makeClip(graph, selectedIds, { source, level, places, ends, links = [] }) {
  const roots = graph.nodes.filter((node) => selectedIds.has(node.id)
    && (node.parent ?? null) === level);
  const inside = roots.flatMap((node) => findContents(graph, node.id));
  const copied = new Set([...roots.map((node) => node.id), ...inside]);
  const layout = {};

  // The top nodes of the clip forget where they were nested.
  const nodes = graph.nodes.filter((node) => copied.has(node.id)).map((node) => {
    const isRoot = roots.includes(node);
    const saved = graph.layout?.[node.id];
    const { parent, ...rest } = node;
    if (isRoot) {
      layout[node.id] = { ...saved, x: places.get(node.id).x, y: places.get(node.id).y };
    } else if (saved !== undefined) {
      layout[node.id] = saved;
    }
    return isRoot ? rest : node;
  });

  const linked = new Set(links.map((link) => link.nodeId));
  const connectors = copyLines(graph, selectedIds, { copied, linked }, { ends, layout });
  const clip = { flowgraph: CLIP_MARK, source, nodes, connectors, layout };

  return links.length > 0 ? { ...clip, links } : clip;
}

/**
 * Choose the lines that go into a clip, and note where their ends are.
 * A line between a copied node and a copied outside node goes along too.
 */
function copyLines(graph, selectedIds, { copied, linked }, { ends, layout }) {
  const parentOf = new Map(graph.nodes.map((node) => [node.id, node.parent]));
  const connectors = [];

  for (const line of graph.connectors) {
    const attached = ENDS.map((end) => line[end]).filter((id) => id !== undefined);
    const isFree = attached.length < ENDS.length;
    const home = line.parent !== undefined ? line.parent : parentOf.get(attached[0]);
    const isInside = isFree && copied.has(home);
    const isKept = (id) => copied.has(id) || linked.has(id);
    const belongs = attached.every(isKept)
      && (isFree ? isInside : attached.some((id) => copied.has(id)));
    if (!belongs && !selectedIds.has(line.id)) {
      continue;
    }

    // A line inside a copied node stays as it is. Others remember where they were shown.
    const via = graph.layout?.[line.id]?.via;
    const shownPoints = via === undefined ? ends.get(line.id) : { ...ends.get(line.id), via };
    const points = isInside ? graph.layout?.[line.id] : shownPoints;
    if (points !== undefined) {
      layout[line.id] = points;
    }
    const { parent, ...rest } = line;
    connectors.push(isInside ? line : rest);
  }

  return connectors;
}

/**
 * Read a clip from clipboard text.
 * A whole graph file is read as a clip too, so a graph written elsewhere can be pasted.
 *
 * @param {string} text Whatever was on the clipboard.
 * @returns {?object} The clip, or null if the text is something else.
 */
export function parseClip(text) {
  let clip;
  try {
    clip = JSON.parse(text);
  } catch {
    return null;
  }

  // A graph file has no clip mark and may have no positions. It comes from no open file.
  if (clip?.version === GRAPH_VERSION) {
    const { nodes, connectors, layout = {} } = clip;
    clip = { flowgraph: CLIP_MARK, source: null, nodes, connectors, layout };
  }

  const isItem = (item) => typeof item?.id === "string" && item.id !== "";
  const isClip = clip?.flowgraph === CLIP_MARK
    && Array.isArray(clip.nodes) && clip.nodes.every(isItem)
    && Array.isArray(clip.connectors) && clip.connectors.every(isItem)
    && typeof clip.layout === "object" && clip.layout !== null;

  if (!isClip || hasParentLoop(clip.nodes)) {
    return null;
  }

  // Links that make no sense are left out. The rest of the clip is still fine.
  const isLink = (link) => typeof link?.nodeId === "string"
    && Number.isFinite(link.x) && Number.isFinite(link.y);
  const { links, ...rest } = clip;

  return Array.isArray(links) && links.every(isLink) && links.length > 0
    ? { ...rest, links }
    : rest;
}

/** Spot nodes that are inside themselves, which text from elsewhere could claim. */
function hasParentLoop(nodes) {
  const parentOf = new Map(nodes.map((node) => [node.id, node.parent]));

  return nodes.some((node) => {
    const visited = new Set();
    let current = node.id;
    while (parentOf.has(current) && !visited.has(current)) {
      visited.add(current);
      current = parentOf.get(current);
    }
    return visited.has(current);
  });
}
