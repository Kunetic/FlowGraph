// What happens when you select, drag, double-click or rename on the canvas.

import { buildOpenAddress } from "./breadcrumb.js";
import { findItem, moveNode, setLabel } from "./graph_edits.js";

export class CanvasActions {
  #store;
  #canvas;
  #labelEditor;

  /**
   * @param {import("./graph_store.js").GraphStore} store
   * @param {import("./canvas_view.js").CanvasView} canvas
   * @param {import("./label_editor.js").LabelEditor} labelEditor
   */
  constructor(store, canvas, labelEditor) {
    this.#store = store;
    this.#canvas = canvas;
    this.#labelEditor = labelEditor;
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
  #editLabel(item) {
    const center = this.#canvas.findLabelCenter(item.id);
    this.#labelEditor.open(item.id, item.label ?? "", center);
  }

  /** Where the nodes of the current level are now. */
  #findViewPositions() {
    const { view, boxes } = this.#canvas;

    return new Map(view.nodes.map((node) => [node.id, boxes.get(node.id)]));
  }
}
