// What happens when you add, select, drag, double-click, rename or delete on the canvas.

import { buildOpenAddress } from "./breadcrumb.js";
import {
  addConnector, addNode, deleteItem, findContents, findItem, moveNode, setEnd, setLabel,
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

  /** Show a node where it is being dragged, without changing the graph yet. */
  previewMove(nodeId, position) {
    if (findItem(this.#store.graph, nodeId) === undefined) {
      return;
    }

    const boxes = this.#canvas.boxes;
    const moved = new Map(boxes).set(nodeId, { ...boxes.get(nodeId), ...position });
    this.#canvas.draw(this.#canvas.view.connectors, moved);
  }

  /** Put a dragged node where it was dropped. */
  keepMove(nodeId, position) {
    if (findItem(this.#store.graph, nodeId) === undefined) {
      return;
    }

    const graph = moveNode(this.#store.graph, nodeId, position, this.#findViewPositions());
    this.#store.apply(graph);
  }

  /** Show a line end where it is being dragged. */
  previewEnd(connectorId, end, clientX, clientY) {
    const point = this.#viewport.toDrawing(clientX, clientY);
    const target = this.#canvas.findBoxAt(point);
    const { view, boxes } = this.#canvas;

    // Without a node underneath, the end follows the mouse.
    const dragId = "dragged end";
    const moved = new Map(boxes)
      .set(dragId, { ...point, width: 0, height: 0, isFree: true });
    const connectors = view.connectors.map((line) => (line.id === connectorId
      ? { ...line, [end]: target?.id ?? dragId }
      : line));

    this.#canvas.draw(connectors, moved);
    this.#canvas.markDropTarget(target?.id ?? null);
  }

  /** Attach a dropped line end to the node under it, or leave it free. */
  keepEnd(connectorId, end, clientX, clientY) {
    const point = this.#viewport.toDrawing(clientX, clientY);
    const box = this.#canvas.findBoxAt(point);
    const shown = this.#findShownEnds(connectorId);
    const otherEnd = end === "from" ? "to" : "from";

    // A line between two stubs would not be on this level any more.
    if (!(box?.side && shown[otherEnd]?.side)) {
      const target = box === undefined
        ? { point: { x: Math.round(point.x), y: Math.round(point.y) } }
        : { nodeId: box.side ? box.nodeId : box.id };
      const { viewId } = this.#canvas;
      this.#store.apply(setEnd(this.#store.graph, connectorId, end, target, viewId, shown));
    }
    this.#canvas.render(this.#store.graph);
  }

  /** Add a node or line that was dropped from the palette. */
  addFromPalette(kind, clientX, clientY) {
    const point = this.#viewport.toDrawing(clientX, clientY);
    const added = kind === "node" ? this.#addNodeAt(point) : this.#addLineAt(point);

    this.#store.apply(added.graph);
    this.select(added.id);

    // A new node is named straight away.
    if (kind === "node") {
      this.#editLabel(findItem(this.#store.graph, added.id), true);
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

  /** Forget a drag that was interrupted. */
  cancelDrag() {
    this.#canvas.render(this.#store.graph);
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

  /** Make a node centered on a point, on the current level. */
  #addNodeAt(point) {
    const position = {
      x: Math.round(point.x - NEW_NODE_OFFSET.x),
      y: Math.round(point.y - NEW_NODE_OFFSET.y),
    };
    const where = {
      parentId: this.#canvas.viewId, position, viewPositions: this.#findViewPositions(),
    };

    const added = addNode(this.#store.graph, where);

    return { ...added, graph: setLabel(added.graph, added.id, NEW_NODE_LABEL) };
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

  /** The boxes a line's two ends are attached to on screen. */
  #findShownEnds(connectorId) {
    const line = this.#canvas.view.connectors.find((item) => item.id === connectorId);

    return { from: this.#canvas.boxes.get(line.from), to: this.#canvas.boxes.get(line.to) };
  }

  /** Where the nodes of the current level are now. */
  #findViewPositions() {
    const { view, boxes } = this.#canvas;

    return new Map(view.nodes.map((node) => [node.id, boxes.get(node.id)]));
  }
}
