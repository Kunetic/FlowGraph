// What happens while you drag something on the canvas, and when you let go.

import { findDropLevel, markDropLevel } from "./breadcrumb.js";
import { resizeBox } from "./box_resize.js";
import { moveControlPoint, shiftControlPoints } from "./control_points.js";
import { moveAttachment } from "./decorations.js";
import { findItem, moveNodes, resizeNode, setEnd } from "./graph_edits.js";
import { moveNodesIntoNode } from "./nesting_edits.js";
import { moveOutsideNode } from "./outside_positions.js";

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

  /** Show nodes where they are being dragged, and what they would be dropped into. */
  previewMove(nodeId, position, clientX, clientY) {
    const moved = this.#findMoved(nodeId, position);
    const boxes = new Map(this.#canvas.boxes);
    for (const box of moved) {
      boxes.set(box.id, box);
    }

    // Lines that move with both ends take their control points along.
    const { lineIds, distance } = this.#findCarriedLines(nodeId, moved);
    const shift = ({ x, y }) => ({ x: x + distance.x, y: y + distance.y });
    const connectors = this.#canvas.view.connectors.map((line) => (lineIds.includes(line.id)
      ? { ...line, via: line.via.map(shift) }
      : line));
    this.#canvas.draw(connectors, boxes);
    // A stub is only moved, never dropped into anything, nor is what moves along with it.
    if (this.#canvas.boxes.get(nodeId).side) {
      return;
    }

    const { level, target } = this.#findDropTarget(moved, clientX, clientY);
    markDropLevel(level);
    this.#canvas.markDropTarget(target?.id ?? null);
  }

  /** Put dragged nodes where they were dropped: on the path, into a node, or just moved. */
  keepMove(nodeId, position, clientX, clientY) {
    markDropLevel(undefined);
    const box = this.#canvas.boxes.get(nodeId);
    if (box === undefined || (!box.side && findItem(this.#store.graph, nodeId) === undefined)) {
      return;
    }

    const moved = this.#findMoved(nodeId, position);
    const { level, target } = box.side ? {} : this.#findDropTarget(moved, clientX, clientY);
    const parentId = level !== undefined ? level : target?.id;
    this.#store.apply(parentId === undefined
      ? this.#moveOnThisLevel(nodeId, moved)
      : this.#moveToLevel(moved, parentId));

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
      ? { ...line, [end]: target?.id ?? dragId, [`${end}Side`]: target && line[`${end}Side`] }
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

  /** Show a line's control point where it is being dragged. */
  previewControl(lineId, index, clientX, clientY) {
    const point = this.#viewport.toDrawing(clientX, clientY);
    const connectors = this.#canvas.view.connectors.map((line) => (line.id === lineId
      ? { ...line, via: line.via.map((stop, number) => (number === index ? point : stop)) }
      : line));

    this.#canvas.draw(connectors, this.#canvas.boxes);
  }

  /** Keep a control point where it was dropped, and select it. */
  keepControl(lineId, index, clientX, clientY) {
    const point = this.#viewport.toDrawing(clientX, clientY);

    this.#store.apply(moveControlPoint(this.#store.graph, lineId, index, point));
    this.#canvas.selectControl(lineId, index);
  }

  /** Show a decoration's icon under the mouse, and the node it would be put on. */
  previewIconMove(nodeId, index, clientX, clientY) {
    const point = this.#viewport.toDrawing(clientX, clientY);
    const target = this.#canvas.findNodeAt(point, new Set([nodeId]));

    this.#canvas.moveIcon(nodeId, index, point);
    this.#canvas.markDropTarget(target?.id ?? null);
  }

  /** Put a dragged decoration on the node it was dropped on, and select it there. */
  keepIconMove(nodeId, index, clientX, clientY) {
    const point = this.#viewport.toDrawing(clientX, clientY);
    const target = this.#canvas.findNodeAt(point, new Set([nodeId]));
    if (target === undefined) {
      this.#canvas.render(this.#store.graph);
      return;
    }

    // Selecting nothing first closes its text panel while the panel's place is still right.
    this.#canvas.select([]);
    this.#store.apply(moveAttachment(this.#store.graph, nodeId, index, target.id));
    const { attachments } = findItem(this.#store.graph, target.id);
    this.#canvas.selectIcon(target.id, attachments.length - 1);
  }

  /** Forget a drag that was interrupted. */
  cancel() {
    markDropLevel(undefined);
    this.#canvas.render(this.#store.graph);
  }

  /** The boxes that move along with a dragged node, at their new places. */
  #findMoved(nodeId, position) {
    const { boxes, selectedIds } = this.#canvas;
    const dragged = boxes.get(nodeId);
    const dx = position.x - dragged.x;
    const dy = position.y - dragged.y;

    // A selected node takes the rest of the selection with it, including loose line ends.
    const isMoving = (box) => (selectedIds.has(nodeId)
      ? selectedIds.has(box.connectorId ?? box.id)
      : box.id === nodeId);

    return [...boxes.values()].filter(isMoving)
      .map((box) => ({ ...box, x: Math.round(box.x + dx), y: Math.round(box.y + dy) }));
  }

  /** Find the path step or node under the mouse. */
  #findDropTarget(moved, clientX, clientY) {
    const level = findDropLevel(clientX, clientY);
    const point = this.#viewport.toDrawing(clientX, clientY);
    const movedIds = new Set(moved.map((box) => box.id));
    const target = level === undefined ? this.#canvas.findNodeAt(point, movedIds) : undefined;

    return { level, target };
  }

  /** The lines with control points whose ends both move, and how far they move. */
  #findCarriedLines(nodeId, moved) {
    const movedIds = new Set(moved.map((box) => box.id));
    const lines = this.#canvas.view.connectors
      .filter((line) => line.via !== undefined && movedIds.has(line.from) && movedIds.has(line.to));
    const before = this.#canvas.boxes.get(nodeId);
    const after = moved.find((box) => box.id === nodeId);

    return {
      lineIds: lines.map((line) => line.id),
      distance: { x: after.x - before.x, y: after.y - before.y },
    };
  }

  /** Save the new positions of moved nodes, stubs, loose line ends and control points. */
  #moveOnThisLevel(nodeId, moved) {
    const nodes = moved.filter((box) => !box.isFree && !box.side);
    const positions = new Map(nodes.map((box) => [box.id, box]));
    const nodePositions = this.#canvas.findNodePositions();
    const { viewId } = this.#canvas;
    const graph = moved.filter((box) => box.side).reduce((result, box) => (
      moveOutsideNode(result, viewId, box.nodeId, box)
    ), moveNodes(this.#store.graph, positions, nodePositions));

    const ended = moved.filter((box) => box.isFree).reduce((result, box) => (
      setEnd(result, box.connectorId, box.end, { point: box }, viewId)
    ), graph);
    const { lineIds, distance } = this.#findCarriedLines(nodeId, moved);

    return shiftControlPoints(ended, lineIds, distance);
  }

  /** Move the dragged nodes to another level. */
  #moveToLevel(moved, parentId) {
    const nodeIds = moved.filter((box) => !box.isFree && !box.side).map((box) => box.id);
    const positions = this.#canvas.findNodePositions();

    return moveNodesIntoNode(this.#store.graph, nodeIds, parentId, positions);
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
