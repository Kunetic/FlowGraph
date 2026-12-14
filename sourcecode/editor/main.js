// Starts the editor and connects its parts.
// The graph itself lives in the GraphStore. The page only displays it.

import { CanvasActions } from "./canvas_actions.js";
import { CanvasView } from "./canvas_view.js";
import { FileActions } from "./file_actions.js";
import { fetchGraph, saveGraph } from "./graph_client.js";
import { GraphStore } from "./graph_store.js";
import { LabelEditor } from "./label_editor.js";
import { watchPointer } from "./pointer_controls.js";
import { Toolbar } from "./toolbar.js";
import { Viewport } from "./viewport.js";

const element = (id) => document.getElementById(id);

/** Load the graph and make the page ready for editing. */
async function startEditor() {
  const report = await fetchGraph();

  // A broken file gets a list of problems instead of a drawing.
  if (report.errors.length > 0) {
    showErrors(report.errors);
    return;
  }

  const parts = createParts(report);
  connectMouse(parts);
  connectWindow(parts);

  // The bar is shown first, so the drawing knows how much room it has.
  element("toolbar").hidden = false;
  parts.canvas.render(parts.store.graph);
  parts.canvas.restoreCamera();
  parts.toolbar.setUnsaved(false);
}

/** Make the objects that do the work, and tell them about each other. */
function createParts(report) {
  const viewport = new Viewport(element("canvas"));
  const canvas = new CanvasView(element("canvas"), viewport, element("path"));

  // The store calls this after every change.
  const store = new GraphStore(report.graph, report.fingerprint, saveGraph, () => {
    canvas.render(store.graph);
    toolbar.setUnsaved(store.hasUnsavedChanges);
  });
  const labelEditor = new LabelEditor(element("label-editor"), (id, label) => {
    actions.rename(id, label);
  });
  const actions = new CanvasActions(store, canvas, labelEditor);
  const toolbar = new Toolbar({ save: element("save"), status: element("status") }, () => {
    files.save();
  });
  const files = new FileActions(store, toolbar, labelEditor);

  return { viewport, canvas, store, labelEditor, actions, toolbar, files };
}

/** Hook up selecting, dragging, panning and zooming. */
function connectMouse({ viewport, canvas, actions, labelEditor }) {
  watchPointer(element("canvas"), {
    getBoxes: () => canvas.boxes,
    getScale: () => viewport.scale,
    onSelect: (id) => actions.select(id),
    onDrag: (id, position) => actions.previewMove(id, position),
    onDrop: (id, position) => actions.keepMove(id, position),
    onCancel: () => actions.cancelDrag(),
    onDoubleClick: (id, isOnLabel) => actions.handleDoubleClick(id, isOnLabel),
    onOpen: (id) => actions.open(id),
    onPan: (dx, dy) => viewport.pan(dx, dy),
    onZoom: (clientX, clientY, factor) => {
      // The text field would no longer sit on its label.
      labelEditor.commit();
      viewport.zoom(clientX, clientY, factor);
    },
  });
}

/** Listen for shortcuts, view changes and closing the page. */
function connectWindow(parts) {
  const { canvas, store, actions, labelEditor } = parts;

  window.addEventListener("keydown", (event) => handleShortcut(event, parts));

  // Following a link, double-clicking or going back changes the address.
  window.addEventListener("hashchange", () => {
    actions.select(null);
    canvas.render(store.graph);
    canvas.restoreCamera();
  });

  window.addEventListener("beforeunload", (event) => {
    labelEditor.commit();
    if (store.hasUnsavedChanges) {
      event.preventDefault();
    }
  });
}

/** Ctrl+S saves, Ctrl+Z undoes and Home shows everything. */
function handleShortcut(event, { canvas, store, files }) {
  const key = event.key.toLowerCase();
  const isCommand = (event.ctrlKey || event.metaKey) && !event.shiftKey;

  // Inside a text field, the browser's own undo and Home are what you expect.
  const isTyping = event.target.tagName === "INPUT";

  if (isCommand && key === "s") {
    event.preventDefault();
    files.save();
  } else if (isCommand && key === "z" && !isTyping) {
    event.preventDefault();
    store.undo();
  } else if (key === "home" && !isTyping) {
    event.preventDefault();
    canvas.fit();
  }
}

/** List problems on the page so they can be fixed. */
function showErrors(errors) {
  const list = element("errors");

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
