// Starts the editor and connects its parts.
// The graph itself lives in the GraphStore. The page only displays it.

import { ArrowPanel } from "./arrow_panel.js";
import { CanvasActions } from "./canvas_actions.js";
import { CanvasView } from "./canvas_view.js";
import { ClipboardActions } from "./clipboard_actions.js";
import { DetailPanel } from "./detail_panel.js";
import { DragActions } from "./drag_actions.js";
import { FileActions } from "./file_actions.js";
import { FileMenu } from "./file_menu.js";
import { copyFileFormat } from "./format_copy.js";
import { fetchGraph, saveGraph } from "./graph_client.js";
import { GraphStore } from "./graph_store.js";
import { LabelEditor } from "./label_editor.js";
import { watchPalette } from "./palette.js";
import { watchPointer } from "./pointer_controls.js";
import { RecentMenuItems } from "./recent_menu_items.js";
import { SelectionActions } from "./selection_actions.js";
import { TopBar } from "./top_bar.js";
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
  connectPalette(parts);
  connectWindow(parts);

  // The bar is shown first, so the drawing knows how much room it has.
  element("top-bar").hidden = false;
  parts.topBar.setFileName(report.name);
  parts.canvas.render(parts.store.graph);
  parts.canvas.restoreCamera();
  parts.topBar.setUnsaved(false);
}

/** Make the objects that do the work, and tell them about each other. */
function createParts(report) {
  const viewport = new Viewport(element("canvas"));
  const canvas = new CanvasView(element("canvas"), viewport, element("path"));

  // The store calls this after every change.
  const store = new GraphStore(report.graph, report.fingerprint, saveGraph, () => {
    canvas.render(store.graph);
    topBar.setUnsaved(store.hasUnsavedChanges);
    details.refresh();
    arrows.refresh();
  });
  const details = new DetailPanel(element("details"), store, () => canvas.select([]));
  const arrows = new ArrowPanel(element("arrows"), store, () => canvas.selectedIds);

  // The text panel is open exactly while a decoration is selected.
  // The arrow panel follows the selection while it is open.
  canvas.watchSelection((icon) => {
    if (icon === null) {
      details.close();
    } else {
      details.show(icon.nodeId, icon.index);
    }
    arrows.refresh();
  });
  const labelEditor = new LabelEditor(element("label-editor"), (id, label) => {
    actions.rename(id, label);
  });
  const actions = new CanvasActions(store, canvas, labelEditor, viewport);
  const topBar = new TopBar({
    fileName: element("file-name"),
    unsavedDot: element("unsaved-dot"),
    status: element("status"),
  });
  const files = new FileActions(store, topBar, labelEditor, report.isTemporary);
  const recentItems = new RecentMenuItems(element("menu"));
  new FileMenu(element("menu-button"), element("menu"), {
    newFile: () => files.newFile(),
    open: () => files.open(),
    save: () => files.save(),
    saveAs: () => files.saveAs(),
    rename: () => files.rename(),
    copyFormat: () => copyFileFormat(topBar),
    openRecent: (path) => files.openRecent(path),
  }, () => recentItems.refresh());

  const drags = new DragActions(store, canvas, viewport);
  const clipboard = new ClipboardActions(
    store, canvas, viewport, () => topBar.fileName, (message) => topBar.setStatus(message),
  );
  const menus = new SelectionActions(store, canvas, actions, arrows, clipboard);
  clipboard.watch();

  return {
    viewport, canvas, store, labelEditor, actions, drags, menus, clipboard, topBar, files, details,
  };
}

/** Hook up selecting, dragging, panning and zooming. */
function connectMouse({ viewport, canvas, actions, drags, menus, labelEditor, details }) {
  watchPointer(element("canvas"), {
    getBoxes: () => canvas.boxes,
    getScale: () => viewport.scale,
    onPress: () => actions.commitTyping(),
    onSelect: (id) => actions.select(id),
    isInGroup: (id) => actions.isInGroup(id),
    onToggle: (id) => actions.toggle(id),
    onSelectInside: (rectangle, isAdding) => actions.selectInside(rectangle, isAdding),
    onDrag: (id, position, x, y) => drags.previewMove(id, position, x, y),
    onDrop: (id, position, x, y) => drags.keepMove(id, position, x, y),
    onEndDrag: (id, end, x, y) => drags.previewEnd(id, end, x, y),
    onEndDrop: (id, end, x, y) => drags.keepEnd(id, end, x, y),
    onControlDrag: (id, index, x, y) => drags.previewControl(id, index, x, y),
    onControlDrop: (id, index, x, y) => drags.keepControl(id, index, x, y),
    onSelectControl: (id, index) => actions.selectControl(id, index),
    onResize: (id, edges, dx, dy) => drags.previewResize(id, edges, dx, dy),
    onResizeDrop: (id, edges, dx, dy) => drags.keepResize(id, edges, dx, dy),
    onCancel: () => drags.cancel(),
    onClickLabel: (id) => actions.editLabel(id),
    onDoubleClick: (id, isOnLabel, x, y) => actions.handleDoubleClick(id, isOnLabel, x, y),
    onOpen: (id) => actions.open(id),
    onJump: (stubId) => actions.jumpTo(stubId),
    onSelectIcon: (id, index) => actions.selectIcon(id, index),
    onIconDrag: (id, index, x, y) => drags.previewIconMove(id, index, x, y),
    onIconDrop: (id, index, x, y) => drags.keepIconMove(id, index, x, y),
    onContextMenu: (...where) => menus.showMenu(...where),
    onPan: (dx, dy) => viewport.pan(dx, dy),
    onZoom: (clientX, clientY, factor) => {
      // The text field would no longer sit on its label.
      labelEditor.commit();
      viewport.zoom(clientX, clientY, factor);
    },
  });
}

/** Let new nodes and lines be dragged onto the drawing. */
function connectPalette({ actions, labelEditor, details }) {
  element("palette").hidden = false;
  watchPalette(element("palette"), element("canvas"), {
    onStart: () => labelEditor.commit(),
    onMove: (kind, x, y) => actions.previewDrop(kind, x, y),
    onEnd: () => actions.endDropPreview(),
    onDrop: (kind, x, y) => {
      if (kind !== "text") {
        actions.addFromPalette(kind, x, y);
        return;
      }
      if (actions.addTextBoxAt(x, y)) {
        details.edit();
      }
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

/** Keys for save, undo, select all, duplicate, delete and fit. Copy and paste are elsewhere. */
function handleShortcut(event, { canvas, store, files, actions, clipboard, details }) {
  const key = event.key.toLowerCase();
  const isCommand = (event.ctrlKey || event.metaKey) && !event.shiftKey;

  // Inside a text field, the browser's own undo and Home are what you expect.
  const isTyping = ["INPUT", "TEXTAREA"].includes(event.target.tagName);

  if (isCommand && key === "s") {
    event.preventDefault();
    details.commit();
    files.save();
  } else if (isCommand && key === "z" && !isTyping) {
    event.preventDefault();
    store.undo();
  } else if (isCommand && key === "d") {
    // Always stopped, because the browser would open its bookmark box.
    event.preventDefault();
    if (!isTyping) {
      clipboard.duplicate();
    }
  } else if (isCommand && key === "a" && !isTyping) {
    event.preventDefault();
    actions.selectAll();
  } else if ((key === "delete" || key === "backspace") && !isTyping) {
    // Mac keyboards send Backspace for their delete key.
    event.preventDefault();
    actions.deleteSelected();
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
