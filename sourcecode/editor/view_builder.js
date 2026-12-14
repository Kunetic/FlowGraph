// Decides what is shown when you look inside one node, or at the top level.
// Only the direct children of the open node are shown.
// Lines are moved to the boxes you can see, and lines that leave the view end at a stub.

/**
 * Build the contents of one view.
 *
 * @param {object} graph A graph that passed the server's checks.
 * @param {?string} openId The node to look inside, or null for the top level.
 * @returns {{nodes: object[], stubs: object[], connectors: object[], path: object[]}}
 */
export function buildView(graph, openId) {
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const containerIds = new Set(graph.nodes.map((node) => node.parent));

  // A node with nothing inside cannot be opened, so fall back to the top level.
  const viewId = openId !== null && containerIds.has(openId) ? openId : null;

  const nodes = graph.nodes
    .filter((node) => (node.parent ?? null) === viewId)
    .map((node) => ({
      id: node.id,
      label: node.label ?? "",
      isContainer: containerIds.has(node.id),
    }));

  const { connectors, stubs } = routeConnectors(graph.connectors, viewId, nodesById);

  return { nodes, stubs, connectors, path: findPath(viewId, nodesById) };
}

/** Choose the lines of a view, and add stubs for the ones that leave it. */
function routeConnectors(connectors, viewId, nodesById) {
  const routed = [];
  const stubs = new Map();

  for (const connector of connectors) {
    const from = findVisibleId(connector.from, viewId, nodesById);
    const to = findVisibleId(connector.to, viewId, nodesById);

    // Skip lines that are elsewhere, or hidden inside one closed box.
    const isElsewhere = from === null && to === null;
    const isHidden = from === to && !(connector.from === from && connector.to === to);
    if (isElsewhere || isHidden) {
      continue;
    }

    routed.push({
      ...connector,
      from: from ?? addStub(stubs, "left", connector.from, nodesById),
      to: to ?? addStub(stubs, "right", connector.to, nodesById),
    });
  }

  return { connectors: routed, stubs: [...stubs.values()] };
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

/** Make sure there is a stub for an outside node, and give back its ID. */
function addStub(stubs, side, nodeId, nodesById) {
  const id = JSON.stringify(["stub", side, nodeId]);
  stubs.set(id, { id, side, label: nameNode(nodesById.get(nodeId)) });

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
  return node.label || "(unnamed)";
}
