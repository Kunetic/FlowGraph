// Starts the viewer: get the graph, then draw the view named in the page address.
// This file owns the graph data. The page only displays it.

import { buildOpenAddress, drawPath } from "./breadcrumb.js";
import { fetchGraph } from "./graph_client.js";
import { placeNodes } from "./node_placement.js";
import { drawGraph } from "./svg_renderer.js";
import { buildView } from "./view_builder.js";

let graph = null;

/** Load the graph and put it on the page. */
async function showGraph() {
  const report = await fetchGraph();

  // A broken file gets a list of problems instead of a drawing.
  if (report.errors.length > 0) {
    showErrors(report.errors);
    return;
  }

  graph = report.graph;
  drawView();

  // Following a link, double-clicking or going back changes the address.
  window.addEventListener("hashchange", drawView);
}

/** Draw the level of the graph that the page address asks for. */
function drawView() {
  const openId = new URLSearchParams(window.location.hash.slice(1)).get("open");
  const view = buildView(graph, openId);

  drawPath(document.getElementById("path"), view.path);
  const boxes = placeNodes(view, graph.layout ?? {});
  drawGraph(document.getElementById("canvas"), view.connectors, boxes, openNode);
  window.scrollTo(0, 0);
}

/** Look inside a node. */
function openNode(nodeId) {
  window.location.hash = buildOpenAddress(nodeId);
}

/** List problems on the page so they can be fixed. */
function showErrors(errors) {
  const list = document.getElementById("errors");

  // One line per problem.
  for (const message of errors) {
    const item = document.createElement("li");
    item.textContent = message;
    list.append(item);
  }

  list.hidden = false;
}

try {
  await showGraph();
} catch (error) {
  showErrors([`Could not show the graph: ${error.message}`]);
}
