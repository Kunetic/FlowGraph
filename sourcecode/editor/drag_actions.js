// What happens while you drag something on the canvas, and when you let go.

import { findDropLevel, markDropLevel } from "./breadcrumb.js";
import { resizeBox } from "./box_resize.js";
import { findItem, moveNode, resizeNode, setEnd } from "./graph_edits.js";
import { moveIntoNode } from "./nesting_edits.js";

export class DragActions {
  #store;
  #canvas;
  #viewport;

  /**
   * @param {import("./graph_store.js").GraphStore} store
   * @param {import("./canvas_view.js").CanvasView} canvas
   * @param {import("./viewport.js").Viewport} viewport
   */
  constructor(store, canvas, viewport) {
    this.#store = store;
    this.#canvas = canvas;
    this.#viewport = viewport;
  }

  /** Show a node where it is being dragged, and what it would be dropped into. */
  previewMove(nodeId, position, clientX, clientY) {
    this.#previewBox(nodeId, position);

    const { level, target } = this.#findDropTarget(nodeId, clientX, clientY);
    markDropLevel(level);
    this.#canvas.markDropTarget(target?.id ?? null);
  }

  /** Put a dragged node where it was dropped: on the path, into a node, or just moved. */
  keepMove(nodeId, position, clientX, clientY) {
    markDropLevel(undefined);
    if (findItem(this.#store.graph, nodeId) === undefined) {
      return;
    }

    const { level, target } = this.#findDropTarget(nodeId, clientX, clientY);
    const parentId = level !== undefined ? level : target?.id;
    const positions = this.#canvas.findNodePositions();
    this.#store.apply(parentId === undefined
      ? moveNode(this.#store.graph, nodeId, position, positions)
      : moveIntoNode(this.#store.graph, nodeId, parentId, positions));

    // Clear the preview in case nothing changed.
    this.#canvas.render(this.#store.graph);
  }

  /** Show a node at the size it is being dragged to. */
  previewResize(nodeId, edges, dx, dy) {
    this.#previewBox(nodeId, resizeBox(this.#canvas.boxes.get(nodeId), edges, dx, dy));
  }

  /** Keep the size a node was dragged to. */
  keepResize(nodeId, edges, dx, dy) {
    const rectangle = resizeBox(this.#canvas.boxes.get(nodeId), edges, dx, dy);
    const positions = this.#canvas.findNodePositions();

    this.#store.apply(resizeNode(this.#store.graph, nodeId, rectangle, positions));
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

  /** Forget a drag that was interrupted. */
  cancel() {
    markDropLevel(undefined);
    this.#canvas.render(this.#store.graph);
  }

  /** Find the path step or node under the mouse. */
  #findDropTarget(nodeId, clientX, clientY) {
    const level = findDropLevel(clientX, clientY);
    const point = this.#viewport.toDrawing(clientX, clientY);
    const target = level === undefined ? this.#canvas.findNodeAt(point, nodeId) : undefined;

    return { level, target };
  }

  /** Draw the view with one box changed. */
  #previewBox(nodeId, changes) {
    const boxes = this.#canvas.boxes;
    if (!boxes.has(nodeId)) {
      return;
    }

    const changed = new Map(boxes).set(nodeId, { ...boxes.get(nodeId), ...changes });
    this.#canvas.draw(this.#canvas.view.connectors, changed);
  }

  /** The boxes a line's two ends are attached to on screen. */
  #findShownEnds(connectorId) {
    const line = this.#canvas.view.connectors.find((item) => item.id === connectorId);

    return { from: this.#canvas.boxes.get(line.from), to: this.#canvas.boxes.get(line.to) };
  }
}
