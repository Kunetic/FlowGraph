// Turns a selection into a "clip", and reads a clip back from text.
// A clip is a small piece of a graph. It travels on the system clipboard as JSON text,
// so it can be pasted into another file, another tab or a chat.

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
 *     ends: Map<string, {from: object, to: object}>}} shown The file name, the level being
 *     viewed, where its nodes are and where its line ends are.
 * @returns {object} The clip.
 */
export function makeClip(graph, selectedIds, { source, level, places, ends }) {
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

  const connectors = copyLines(graph, selectedIds, copied, { ends, layout });

  return { flowgraph: CLIP_MARK, source, nodes, connectors, layout };
}

/** Choose the lines that go into a clip, and note where their ends are. */
function copyLines(graph, selectedIds, copied, { ends, layout }) {
  const parentOf = new Map(graph.nodes.map((node) => [node.id, node.parent]));
  const connectors = [];

  for (const line of graph.connectors) {
    const attached = ENDS.map((end) => line[end]).filter((id) => id !== undefined);
    const isFree = attached.length < ENDS.length;
    const home = line.parent !== undefined ? line.parent : parentOf.get(attached[0]);
    const isInside = isFree && copied.has(home);
    const belongs = attached.every((id) => copied.has(id))
      && (isFree ? isInside : attached.length > 0);
    if (!belongs && !selectedIds.has(line.id)) {
      continue;
    }

    // A line inside a copied node stays as it is. Others remember where they were shown.
    const points = isInside ? graph.layout?.[line.id] : ends.get(line.id);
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

  return isClip && !hasParentLoop(clip.nodes) ? clip : null;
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
