// What happens when you add, select, double-click, rename or delete on the canvas.

import { buildOpenAddress } from "./breadcrumb.js";
import {
  addConnector, addNode, deleteItem, findContents, findItem, findSpotInside, setLabel,
} from "./graph_edits.js";

const NEW_NODE_LABEL = "Label";
const NEW_NODE_OFFSET = { x: 60, y: 24 };
const NEW_LINE_LENGTH = 120;
const ATTACHED_LINE_LENGTH = 80;

export class CanvasActions {
  #store;
  #canvas;
  #labelEditor;
  #viewport;
  #pendingNodeId = null;

  /**
   * @param {import("./graph_store.js").GraphStore} store
   * @param {import("./canvas_view.js").CanvasView} canvas
   * @param {import("./label_editor.js").LabelEditor} labelEditor
   * @param {import("./viewport.js").Viewport} viewport
   */
  constructor(store, canvas, labelEditor, viewport) {
    this.#store = store;
    this.#canvas = canvas;
    this.#labelEditor = labelEditor;
    this.#viewport = viewport;
  }

  /** Select a node or connector, or nothing. */
  select(id) {
    this.#labelEditor.commit();

    // Stubs stand for nodes elsewhere, so they cannot be selected.
    this.#canvas.select(findItem(this.#store.graph, id) === undefined ? null : id);
  }

  /** Change a label. */
  rename(id, label) {
    this.#store.apply(setLabel(this.#store.graph, id, label));
  }

  /** Light up the node that a palette item is held over. */
  previewDrop(clientX, clientY) {
    const target = this.#canvas.findNodeAt(this.#viewport.toDrawing(clientX, clientY));
    this.#canvas.markDropTarget(target?.id ?? null);
  }

  /** Stop lighting up drop targets. */
  endDropPreview() {
    this.#canvas.markDropTarget(null);
  }

  /** Add a node or line that was dropped from the palette. */
  addFromPalette(kind, clientX, clientY) {
    const point = this.#viewport.toDrawing(clientX, clientY);
    if (kind === "node") {
      this.#addNode(point);
      return;
    }

    const added = this.#addLineAt(point);
    this.#store.apply(added.graph);
    this.select(added.id);
  }

  /** After opening a node to show a new arrival, name it. Call once the view is drawn. */
  continueNaming() {
    const nodeId = this.#pendingNodeId;
    this.#pendingNodeId = null;

    if (nodeId !== null && this.#canvas.boxes.has(nodeId)) {
      this.#canvas.fit();
      this.#startNaming(nodeId);
    }
  }

  /** Delete what is selected. A node with other nodes inside asks first. */
  deleteSelected() {
    const id = this.#canvas.selectedId;
    const item = findItem(this.#store.graph, id);
    if (item === undefined) {
      return;
    }

    const count = findContents(this.#store.graph, id).length;
    const question = `Delete "${item.label ?? ""}" and the ${count} node(s) inside it?`;
    if (count === 0 || window.confirm(question)) {
      this.select(null);
      this.#store.apply(deleteItem(this.#store.graph, id));
    }
  }

  /** A label is renamed. So is a line without one. Elsewhere, a container opens. */
  handleDoubleClick(id, isOnLabel) {
    const item = findItem(this.#store.graph, id);
    if (item === undefined) {
      return;
    }

    const isBareLine = item.from !== undefined && !item.label;
    if (isOnLabel || isBareLine) {
      this.#editLabel(item);
    } else {
      this.open(id);
    }
  }

  /** Look inside a node that contains other nodes. */
  open(nodeId) {
    if (this.#canvas.boxes.get(nodeId)?.isContainer) {
      window.location.hash = buildOpenAddress(nodeId);
    }
  }

  /** Put the text field over the label of a node or connector. */
  #editLabel(item, selectAll = false) {
    const center = this.#canvas.findLabelCenter(item.id);
    this.#labelEditor.open(item.id, item.label ?? "", center, selectAll);
  }

  /** Add a node. Dropped on another node, it goes inside and that node is opened. */
  #addNode(point) {
    const target = this.#canvas.findNodeAt(point);
    const position = target === undefined
      ? { x: Math.round(point.x - NEW_NODE_OFFSET.x), y: Math.round(point.y - NEW_NODE_OFFSET.y) }
      : findSpotInside(this.#store.graph, target.id);
    const added = addNode(this.#store.graph, {
      parentId: target?.id ?? this.#canvas.viewId,
      position,
      viewPositions: this.#canvas.findNodePositions(),
    });
    this.#store.apply(setLabel(added.graph, added.id, NEW_NODE_LABEL));

    // A new node is named straight away, once it is on screen.
    if (target === undefined) {
      this.#startNaming(added.id);
    } else {
      this.#pendingNodeId = added.id;
      this.open(target.id);
    }
  }

  /** Select a new node and type its name. */
  #startNaming(nodeId) {
    this.select(nodeId);
    this.#editLabel(findItem(this.#store.graph, nodeId), true);
  }

  /** Make a line. Dropped on a node, it starts there and the arrow end is free. */
  #addLineAt(point) {
    const box = this.#canvas.findBoxAt(point);
    const freeAt = (x, y) => ({ point: { x: Math.round(x), y: Math.round(y) } });

    const ends = box === undefined
      ? {
        from: freeAt(point.x - NEW_LINE_LENGTH / 2, point.y),
        to: freeAt(point.x + NEW_LINE_LENGTH / 2, point.y),
      }
      : {
        from: { nodeId: box.side ? box.nodeId : box.id },
        to: freeAt(box.x + box.width + ATTACHED_LINE_LENGTH, box.y + box.height / 2),
      };

    return addConnector(this.#store.graph, { parentId: this.#canvas.viewId, ...ends });
  }
}
