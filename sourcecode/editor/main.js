// Starts the viewer: get the graph, work out where everything goes, and draw it.
// This file owns the graph data. The page only displays it.

import { fetchGraph } from "./graph_client.js";
import { placeNodes } from "./node_placement.js";
import { drawGraph } from "./svg_renderer.js";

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
  drawGraph(document.getElementById("canvas"), graph, placeNodes(graph));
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
