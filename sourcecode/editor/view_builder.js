// Decides what is shown when you look inside one node, or at the top level.
// Only the direct children of the open node are shown.
// Lines are moved to the boxes you can see, and lines that leave the view end at a stub.
// There is one stub per outside node: on the left if it sends anything in, else on the right.
// A node linked to the view in "outside" gets a stub too, even without lines.
// A line with a free end is only shown on the level it belongs to.
// A line whose end is inside a closed box is a summary line. Summary lines between
// the same two boxes are shown as one line without a label, or not at all.

import { hasArrow } from "./arrows.js";
import { LINE_LABEL_LIMIT, nameShortly, NODE_LABEL_LIMIT, shortenLabel } from "./labels.js";

/**
 * Build the contents of one view.
 *
 * @param {object} graph A graph that passed the server's checks.
 * @param {?string} openId The node to look inside, or null for the top level.
 * @param {{showSummaries?: boolean}} [options] Whether to show summary lines.
 * @returns {{nodes: object[], stubs: object[], freeEnds: object[], connectors: object[],
 *     path: object[]}} A summary line has isSummary, and no label.
 */
export function buildView(graph, openId, { showSummaries = true } = {}) {
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const parentIds = new Set(graph.nodes.map((node) => node.parent));

  // Fall back to the top level if the node no longer exists.
  const viewId = openId !== null && nodesById.has(openId) ? openId : null;

  const nodes = graph.nodes
    .filter((node) => (node.parent ?? null) === viewId)
    .map((node) => ({
      id: node.id,
      label: shortenLabel(node.label ?? "", NODE_LABEL_LIMIT),
      isContainer: node.nested === true || parentIds.has(node.id),
    }))
    .map((node) => ({ ...node, icons: listIcons(nodesById.get(node.id), node.isContainer) }));

  const { stubs, ...routes } = routeConnectors(graph.connectors, viewId, nodesById, {
    showSummaries, layout: graph.layout ?? {},
  });
  const places = graph.outside?.[viewId] ?? {};
  addLinkedStubs(stubs, places, viewId, nodesById);

  // A stub that has been moved remembers where it was put.
  const placed = stubs.map((stub) => (Object.hasOwn(places, stub.nodeId)
    ? { ...stub, saved: places[stub.nodeId] }
    : stub));

  return { nodes, ...routes, stubs: placed, path: findPath(viewId, nodesById) };
}

/**
 * The ID of the stub that stands for an outside node.
 *
 * @param {string} nodeId The outside node.
 * @returns {string}
 */
export function findStubId(nodeId) {
  return JSON.stringify(["stub", nodeId]);
}

/** The icons under a node's title: one per attachment, and one for a nested graph. */
function listIcons(node, isContainer) {
  const icons = (node.attachments ?? []).map((item, index) => (
    { kind: item.type === "text" ? "text" : "unknown", index }
  ));

  return isContainer ? [...icons, { kind: "graph", index: "graph" }] : icons;
}

/** Choose the lines of a view, and add stubs and free ends for them. */
function routeConnectors(connectors, viewId, nodesById, { showSummaries, layout }) {
  const routed = [];
  const stubs = new Map();
  const freeEnds = [];
  const summaries = new Map();

  for (const connector of connectors) {
    const isSummary = connector.from !== undefined && connector.to !== undefined
      && isSummaryLine(connector, viewId, nodesById);
    if (connector.from === undefined || connector.to === undefined) {
      if (findHomeId(connector, nodesById) !== viewId) {
        continue;
      }
    } else if (isOutOfSight(connector, viewId, nodesById) || (isSummary && !showSummaries)) {
      continue;
    }

    // Give each end something on screen to attach to.
    const place = (end, side) => {
      const nodeId = connector[end];
      if (nodeId === undefined) {
        const id = JSON.stringify(["free", end, connector.id]);
        freeEnds.push({ id, connectorId: connector.id, end });
        return id;
      }
      return findVisibleId(nodeId, viewId, nodesById) ?? addStub(stubs, side, nodeId, nodesById);
    };
    const ends = { from: place("from", "left"), to: place("to", "right") };
    if (isSummary) {
      addToSummary(summaries, connector, ends);
      continue;
    }
    const label = shortenLabel(connector.label ?? "", LINE_LABEL_LIMIT);
    const shown = { ...connector, label, ...ends };
    // Control points the line passes through, in order.
    const via = layout[connector.id]?.via ?? [];
    if (via.length > 0) {
      shown.via = via;
    }

    // A box that only stands for the node, such as a stub, does not have its sides.
    for (const end of ["from", "to"].filter((name) => ends[name] !== connector[name])) {
      delete shown[`${end}Side`];
    }
    routed.push(shown);
  }

  return { connectors: [...routed, ...summaries.values()], stubs: [...stubs.values()], freeEnds };
}

/** True for a line with an end inside a closed box of this view. */
function isSummaryLine(connector, viewId, nodesById) {
  return ["from", "to"].some((end) => {
    const shownId = findVisibleId(connector[end], viewId, nodesById);
    return shownId !== null && shownId !== connector[end];
  });
}

/** Count a line into the one summary line between its two boxes, whichever way it runs. */
function addToSummary(summaries, connector, ends) {
  // The first line gives the summary its direction.
  const id = JSON.stringify(["summary", ...[ends.from, ends.to].sort()]);
  const summary = summaries.get(id) ?? { id, ...ends, isSummary: true, tips: new Set() };
  const { from, to } = summary;

  for (const end of ["from", "to"].filter((name) => hasArrow(connector, name))) {
    summary.tips.add(ends[end]);
  }
  summary.arrow = findArrow(summary.tips.has(from), summary.tips.has(to));
  summaries.set(id, summary);
}

/** The "arrow" value for a line with a tip at its start, its end, both or neither. */
function findArrow(hasTail, hasHead) {
  if (hasTail && hasHead) {
    return "both";
  }
  if (hasTail) {
    return "tail";
  }
  return hasHead ? undefined : "none";
}

/** The level a line with a free end is shown on. Null is the top level. */
function findHomeId(connector, nodesById) {
  if (connector.parent !== undefined) {
    return connector.parent;
  }

  return nodesById.get(connector.from ?? connector.to)?.parent ?? null;
}

/** True for a line that is elsewhere, or hidden inside one closed box. */
function isOutOfSight(connector, viewId, nodesById) {
  const from = findVisibleId(connector.from, viewId, nodesById);
  const to = findVisibleId(connector.to, viewId, nodesById);
  const isElsewhere = from === null && to === null;
  const isHidden = from === to && !(connector.from === from && connector.to === to);

  return isElsewhere || isHidden;
}

/** Find the box in this view that is, or holds, a node. Gives null if there is none. */
function findVisibleId(nodeId, viewId, nodesById) {
  let current = nodesById.get(nodeId);

  // Walk outward until we reach a direct child of the view.
  while (current !== undefined && (current.parent ?? null) !== viewId) {
    current = nodesById.get(current.parent);
  }

  return current?.id ?? null;
}

/** Add a stub for each node linked to the view that has none yet, and is really outside. */
function addLinkedStubs(stubs, places, viewId, nodesById) {
  const linked = Object.entries(places).filter(([nodeId, place]) => place.link === true
    && nodesById.has(nodeId) && findVisibleId(nodeId, viewId, nodesById) === null);

  for (const [nodeId] of linked) {
    const id = findStubId(nodeId);
    if (!stubs.some((stub) => stub.id === id)) {
      stubs.push({ id, side: "right", nodeId, label: nameNode(nodesById.get(nodeId)) });
    }
  }
}

/** Make sure there is a stub for an outside node, and give back its ID. */
function addStub(stubs, side, nodeId, nodesById) {
  const id = findStubId(nodeId);
  const isLeft = side === "left" || stubs.get(id)?.side === "left";
  const label = nameNode(nodesById.get(nodeId));
  stubs.set(id, { id, side: isLeft ? "left" : "right", nodeId, label });

  return id;
}

/** List the open node and everything around it, outermost first. */
function findPath(viewId, nodesById) {
  const path = [];
  let current = nodesById.get(viewId);

  // Add each surrounding node in front of the previous one.
  while (current !== undefined) {
    path.unshift({ id: current.id, label: nameNode(current) });
    current = nodesById.get(current.parent);
  }

  return path;
}

/** Give a node a readable name for places where a blank would be confusing. */
function nameNode(node) {
  return nameShortly(node.label ?? "") || "(unnamed)";
}
