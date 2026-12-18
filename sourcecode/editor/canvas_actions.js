// What happens when you add, select, double-click, rename or delete on the canvas.

import { buildOpenAddress } from "./breadcrumb.js";
import { addControlPoint, findInsertIndex, removeControlPoint } from "./control_points.js";
import { addTextBox, removeAttachment } from "./decorations.js";
import {
  addConnector, addNode, deleteItems, findContents, findItem, setLabel,
} from "./graph_edits.js";
import { deleteContents, makeNested } from "./nesting_edits.js";
import { unlinkOutsideNodes } from "./outside_positions.js";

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

  /** Keep any label that is being typed. */
  commitTyping() {
    this.#labelEditor.commit();
  }

  /** Select only this node or connector, or nothing. */
  select(id) {
    this.#labelEditor.commit();

    this.#canvas.select(this.#isSelectable(id) ? [id] : []);
  }

  /** Select one decoration's icon, which opens it. */
  selectIcon(nodeId, index) {
    this.#labelEditor.commit();
    this.#canvas.selectIcon(nodeId, index);
  }

  /** Select one control point of a line. */
  selectControl(lineId, index) {
    this.#labelEditor.commit();
    this.#canvas.selectControl(lineId, index);
  }

  /** Put a control point on a line, at a spot in the window, and select it. */
  addControlPointAt(lineId, clientX, clientY) {
    const point = this.#viewport.toDrawing(clientX, clientY);
    const stops = this.#canvas.findLineStops(lineId);
    if (stops.length === 0) {
      return;
    }

    const index = findInsertIndex(stops, point);
    this.#store.apply(addControlPoint(this.#store.graph, lineId, index, point));
    this.#canvas.selectControl(lineId, index);
  }

  /** Add a node or connector to the selection, or take it out. */
  toggle(id) {
    if (!this.#isSelectable(id)) {
      return;
    }

    const selected = new Set(this.#canvas.selectedIds);
    if (!selected.delete(id)) {
      selected.add(id);
    }
    this.#canvas.select(selected);
  }

  /** Select everything inside a rectangle of the window, or add it to the selection. */
  selectInside(rectangle, isAdding) {
    const kept = isAdding ? this.#canvas.selectedIds : [];
    this.#canvas.select([...kept, ...this.#canvas.findIdsInside(rectangle)]);
  }

  /** Select everything on the current level. */
  selectAll() {
    this.#labelEditor.commit();
    const { nodes, stubs, connectors } = this.#canvas.view;
    const lines = connectors.filter((line) => !line.isSummary);
    this.#canvas.select([...nodes, ...stubs, ...lines].map((item) => item.id));
  }

  /** True if a node is one of several selected items. */
  isInGroup(id) {
    return this.#canvas.selectedIds.size > 1 && this.#canvas.selectedIds.has(id);
  }

  /** Change a label. */
  rename(id, label) {
    this.#store.apply(setLabel(this.#store.graph, id, label));
  }

  /** Light up the node that a palette item is held over. A line can also start at a stub. */
  previewDrop(kind, clientX, clientY) {
    const point = this.#viewport.toDrawing(clientX, clientY);
    const target = kind === "line"
      ? this.#canvas.findBoxAt(point)
      : this.#canvas.findNodeAt(point);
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

  /** Put a text box on the node under the mouse and select it. False if there is no node. */
  addTextBoxAt(clientX, clientY) {
    const target = this.#canvas.findNodeAt(this.#viewport.toDrawing(clientX, clientY));
    if (target === undefined) {
      return false;
    }
    this.#store.apply(addTextBox(this.#store.graph, target.id));
    const { attachments } = findItem(this.#store.graph, target.id);
    this.selectIcon(target.id, attachments.length - 1);

    return true;
  }

  /** Delete what is selected. Nodes with other nodes inside ask first. */
  deleteSelected() {
    // A selected control point goes on its own. Its line stays selected.
    const control = this.#canvas.selectedControl;
    if (control !== null) {
      this.#canvas.select([control.lineId]);
      this.#store.apply(removeControlPoint(this.#store.graph, control.lineId, control.index));
      return;
    }

    const icon = this.#canvas.selectedIcon;
    if (icon?.index === "graph") {
      this.deleteContents(icon.nodeId);
      return;
    }
    if (icon !== null) {
      this.select(null);
      this.#store.apply(removeAttachment(this.#store.graph, icon.nodeId, icon.index));
      return;
    }

    const graph = this.#store.graph;
    const ids = [...this.#canvas.selectedIds].filter((id) => findItem(graph, id) !== undefined);
    const inside = ids.flatMap((id) => findContents(graph, id));
    const count = new Set(inside.filter((id) => !ids.includes(id))).size;
    // An outside node only stands for a node elsewhere. Deleting it only removes its link.
    const outsideIds = this.#findSelectedOutsideNodes();

    const question = `Delete the selection and the ${count} node(s) inside it?`;
    if (ids.length + outsideIds.length > 0 && (count === 0 || window.confirm(question))) {
      this.select(null);
      const unlinked = unlinkOutsideNodes(graph, this.#canvas.viewId, outsideIds);
      this.#store.apply(ids.length > 0 ? deleteItems(unlinked, ids) : unlinked);
    }
  }

  /** The nodes that the selected outside boxes stand for. */
  #findSelectedOutsideNodes() {
    return [...this.#canvas.selectedIds].map((id) => this.#canvas.boxes.get(id))
      .filter((box) => box?.side !== undefined).map((box) => box.nodeId);
  }

  /** Delete everything inside a node, after asking. */
  deleteContents(nodeId) {
    const count = findContents(this.#store.graph, nodeId).length;
    const question = `Delete the ${count} node(s) inside it?`;

    if (count === 0 || window.confirm(question)) {
      this.#store.apply(deleteContents(this.#store.graph, nodeId));
    }
  }

  /** A label is renamed. Elsewhere, a line gets a control point and a container opens. */
  handleDoubleClick(id, isOnLabel, clientX, clientY) {
    const item = findItem(this.#store.graph, id);
    if (item === undefined) {
      return;
    }

    const isLine = this.#store.graph.connectors.includes(item);
    if (isOnLabel) {
      this.#editLabel(item);
    } else if (isLine) {
      this.addControlPointAt(id, clientX, clientY);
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

  /** Select a node or line and change its label, with the typing cursor at the end. */
  editLabel(itemId) {
    this.select(itemId);
    this.#editLabel(findItem(this.#store.graph, itemId));
  }

  /** Go to the level of the node that an outside box stands for, and select it. */
  jumpTo(stubId) {
    const { nodeId } = this.#canvas.boxes.get(stubId);
    const parentId = findItem(this.#store.graph, nodeId).parent ?? null;

    // The level is drawn when the address has changed, so the rest waits for that.
    window.addEventListener("hashchange", () => {
      this.select(nodeId);
      this.#canvas.reveal(nodeId);
    }, { once: true });
    window.location.hash = parentId === null ? "" : buildOpenAddress(parentId);
  }

  /** True for a node, a connector or the box of an outside node. */
  #isSelectable(id) {
    return findItem(this.#store.graph, id) !== undefined
      || this.#canvas.boxes.get(id)?.side !== undefined;
  }

  /** Put the text field over the label of a node or connector. */
  #editLabel(item, selectAll = false) {
    const center = this.#canvas.findLabelCenter(item.id);
    const isNode = this.#store.graph.nodes.includes(item);
    this.#labelEditor.open(item.id, item.label ?? "", center, { selectAll, isNode });
  }

  /** Add a node. Dropped on another node, that one becomes nested instead. */
  #addNode(point) {
    const target = this.#canvas.findNodeAt(point);
    if (target !== undefined) {
      this.#nest(target.id);
      return;
    }

    const position = {
      x: Math.round(point.x - NEW_NODE_OFFSET.x),
      y: Math.round(point.y - NEW_NODE_OFFSET.y),
    };
    const added = addNode(this.#store.graph, {
      parentId: this.#canvas.viewId, position, viewPositions: this.#canvas.findNodePositions(),
    });
    this.#store.apply(setLabel(added.graph, added.id, NEW_NODE_LABEL));

    // A new node is named straight away.
    this.startNaming(added.id);
  }

  /** Select a new node and type its name. */
  startNaming(nodeId) {
    this.select(nodeId);
    this.#editLabel(findItem(this.#store.graph, nodeId), true);
  }

  /** Give a node an empty graph of its own, and ask for a name if it has none. */
  #nest(nodeId) {
    this.#store.apply(makeNested(this.#store.graph, nodeId));
    this.select(nodeId);

    const node = findItem(this.#store.graph, nodeId);
    if (!node.label) {
      this.#editLabel(node);
    }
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
