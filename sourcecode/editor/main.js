// Starts the editor and connects its parts.
// The graph itself lives in the GraphStore. The page only displays it.

import { buildOpenAddress, drawPath } from "./breadcrumb.js";
import { fetchGraph, saveGraph } from "./graph_client.js";
import { findItem, moveNode, setLabel } from "./graph_edits.js";
import { GraphStore } from "./graph_store.js";
import { placeNodes } from "./node_placement.js";
import { watchPointer } from "./pointer_controls.js";
import { SidePanel } from "./side_panel.js";
import { drawGraph, markSelected } from "./svg_renderer.js";
import { buildView } from "./view_builder.js";

const svg = document.getElementById("canvas");
let store = null;
let panel = null;
let view = null;
let boxes = new Map();
let selectedId = null;

/** Load the graph and make the page ready for editing. */
async function startEditor() {
  const report = await fetchGraph();

  // A broken file gets a list of problems instead of a drawing.
  if (report.errors.length > 0) {
    showErrors(report.errors);
    return;
  }

  store = new GraphStore(report.graph, report.fingerprint, saveGraph, refresh);
  connectControls();
  drawView(false);
  panel.setUnsaved(false);
  document.getElementById("toolbar").hidden = false;
}

/** Hook up the mouse, keyboard and buttons. */
function connectControls() {
  const elements = Object.fromEntries(["panel", "label", "save", "status"]
    .map((id) => [id, document.getElementById(id)]));
  panel = new SidePanel(elements, {
    onLabel: (id, label) => store.apply(setLabel(store.graph, id, label)),
    onSave: save,
  });

  watchPointer(svg, {
    getBoxes: () => boxes,
    onSelect: select,
    onDrag: previewMove,
    onDrop: keepMove,
    onCancel: () => drawView(true),
    onOpen: openNode,
  });
  watchWindow();
}

/** Listen for shortcuts, view changes and closing the page. */
function watchWindow() {
  window.addEventListener("keydown", handleShortcut);

  // Following a link, double-clicking or going back changes the address.
  window.addEventListener("hashchange", () => {
    select(null);
    drawView(false);
    window.scrollTo(0, 0);
  });

  window.addEventListener("beforeunload", (event) => {
    panel.commit();
    if (store.hasUnsavedChanges) {
      event.preventDefault();
    }
  });
}

/** Ctrl+S saves and Ctrl+Z undoes. */
function handleShortcut(event) {
  const key = event.key.toLowerCase();
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey) {
    return;
  }

  if (key === "s") {
    event.preventDefault();
    save();
  } else if (key === "z" && event.target.tagName !== "INPUT") {
    // Inside a text field, the browser's own undo is what you expect.
    event.preventDefault();
    store.undo();
  }
}

/** Draw the level of the graph that the page address asks for. */
function drawView(keepOrigin) {
  const openId = new URLSearchParams(window.location.hash.slice(1)).get("open");
  view = buildView(store.graph, openId);
  boxes = placeNodes(view, store.graph.layout ?? {});

  drawPath(document.getElementById("path"), view.path);
  drawGraph(svg, view.connectors, boxes, { selectedId, keepOrigin });
}

/** Bring the page up to date after the graph changed. */
function refresh() {
  drawView(true);
  panel.show(findItem(store.graph, selectedId));
  panel.setUnsaved(store.hasUnsavedChanges);
}

/** Select a node or connector, or nothing. */
function select(id) {
  panel.commit();
  panel.leaveField();

  // Stubs stand for nodes elsewhere, so they cannot be selected.
  selectedId = findItem(store.graph, id) === undefined ? null : id;
  markSelected(svg, selectedId);
  panel.show(findItem(store.graph, selectedId));
}

/** Show a node where it is being dragged, without changing the graph yet. */
function previewMove(nodeId, position) {
  if (findItem(store.graph, nodeId) === undefined) {
    return;
  }

  const moved = new Map(boxes).set(nodeId, { ...boxes.get(nodeId), ...position });
  drawGraph(svg, view.connectors, moved, { selectedId, keepOrigin: true });
}

/** Put a dragged node where it was dropped. */
function keepMove(nodeId, position) {
  if (findItem(store.graph, nodeId) === undefined) {
    return;
  }

  const viewPositions = new Map(view.nodes.map((node) => [node.id, boxes.get(node.id)]));
  store.apply(moveNode(store.graph, nodeId, position, viewPositions));
}

/** Look inside a node that contains other nodes. */
function openNode(nodeId) {
  if (boxes.get(nodeId)?.isContainer) {
    window.location.hash = buildOpenAddress(nodeId);
  }
}

/** Write the graph to the file and report any problem. */
async function save() {
  panel.commit();
  panel.setStatus("");

  try {
    const result = await store.save();
    if (result?.status === "conflict") {
      panel.setStatus("Not saved: the file changed on disk. "
        + "Reload the page to get the new version. Your unsaved changes will be lost.");
    } else if (result?.status === "invalid") {
      panel.setStatus(`Not saved: ${result.errors.join(" ")}`);
    }
  } catch (error) {
    panel.setStatus(`Not saved: ${error.message}`);
  }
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
  await startEditor();
} catch (error) {
  showErrors([`Could not show the graph: ${error.message}`]);
}
