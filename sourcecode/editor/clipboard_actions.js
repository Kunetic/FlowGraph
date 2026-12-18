// Copy, cut, paste, duplicate and paste as a link.
// The browser's own clipboard events are used, so the usual keys work on every system.
// Pasting as a link comes from a menu, so it has to ask the browser for the clipboard.

import { findClipCenter, pasteClip } from "./clip_paste.js";
import { makeClip, parseClip } from "./clipboard.js";
import { shapeConnectors } from "./connector_shapes.js";
import { deleteItems, findItem } from "./graph_edits.js";
import { canLinkHere, linkOutsideNode, unlinkOutsideNodes } from "./outside_positions.js";
import { findStubId } from "./view_builder.js";

const DUPLICATE_OFFSET = { x: 20, y: 20 };
// Linked boxes are put a little up and left of the mouse, one under the other.
const LINK_OFFSET = { x: -50, y: -20 };
const LINK_SPACING = 60;

export class ClipboardActions {
  #store;
  #canvas;
  #viewport;
  #getFileName;
  #showStatus;
  #mouse = null;

  /**
   * @param {import("./graph_store.js").GraphStore} store
   * @param {import("./canvas_view.js").CanvasView} canvas
   * @param {import("./viewport.js").Viewport} viewport
   * @param {() => string} getFileName Gives the name of the open file.
   * @param {(message: string) => void} showStatus Tells the user why nothing was pasted.
   */
  constructor(store, canvas, viewport, getFileName, showStatus) {
    this.#store = store;
    this.#canvas = canvas;
    this.#viewport = viewport;
    this.#getFileName = getFileName;
    this.#showStatus = showStatus;
  }

  /** Start listening for copy, cut and paste, and follow the mouse to know where to paste. */
  watch() {
    window.addEventListener("copy", (event) => this.#copy(event));
    window.addEventListener("cut", (event) => this.#cut(event));
    window.addEventListener("paste", (event) => this.#paste(event));
    window.addEventListener("pointermove", (event) => {
      this.#mouse = { x: event.clientX, y: event.clientY };
    });
  }

  /** Paste a copy of the selection next to it, leaving the clipboard alone. */
  duplicate() {
    if (this.#hasSomethingToCopy()) {
      this.#add(this.#makeClip(), DUPLICATE_OFFSET);
    }
  }

  /**
   * Show the nodes copied from this file on this level, as linked outside boxes at a point.
   *
   * @param {number} clientX Where, in the window.
   * @param {number} clientY
   */
  async pasteLinks(clientX, clientY) {
    let text;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      this.#showStatus("The browser did not allow reading the clipboard.");
      return;
    }

    // Only the top nodes of a clip from this file can be linked.
    const clip = parseClip(text);
    const graph = this.#store.graph;
    const { viewId } = this.#canvas;
    const inClip = new Set(clip?.nodes.map((node) => node.id));
    const nodeIds = clip?.source !== this.#getFileName() ? [] : clip.nodes
      .filter((node) => !inClip.has(node.parent) && canLinkHere(graph, viewId, node.id))
      .map((node) => node.id);
    if (nodeIds.length === 0) {
      this.#showStatus("Nothing to link here. Copy a node from another level of this file.");
      return;
    }

    // One change for all of them, so a single undo takes them away.
    const point = this.#viewport.toDrawing(clientX, clientY);
    let linked = graph;
    nodeIds.forEach((nodeId, index) => {
      const x = Math.round(point.x + LINK_OFFSET.x);
      const y = Math.round(point.y + LINK_OFFSET.y + index * LINK_SPACING);
      linked = linkOutsideNode(linked, viewId, nodeId, { x, y });
    });
    this.#store.apply(linked);
    this.#canvas.select(nodeIds.map(findStubId));
  }

  /** True if a node, line or outside node is selected. */
  #hasSomethingToCopy() {
    return [...this.#canvas.selectedIds]
      .some((id) => findItem(this.#store.graph, id) !== undefined)
      || this.#findSelectedLinks().length > 0;
  }

  /** The selected outside nodes: the node each stands for, and where it is shown. */
  #findSelectedLinks() {
    return [...this.#canvas.selectedIds].map((id) => this.#canvas.boxes.get(id))
      .filter((box) => box?.side !== undefined)
      .map((box) => ({ nodeId: box.nodeId, x: Math.round(box.x), y: Math.round(box.y) }));
  }

  /** Put the selection on the clipboard. Says whether there was anything to put there. */
  #copy(event) {
    // In a text field, or with text marked on the page, copying is about the text.
    const hasMarkedText = String(window.getSelection()) !== "";
    if (isTyping() || hasMarkedText || !this.#hasSomethingToCopy()) {
      return false;
    }

    event.preventDefault();
    event.clipboardData.setData("text/plain", JSON.stringify(this.#makeClip(), null, 2));

    return true;
  }

  /** Copy the selection, then remove it. Nothing is asked, as it can be pasted or undone. */
  #cut(event) {
    if (!this.#copy(event)) {
      return;
    }

    const ids = [...this.#canvas.selectedIds];
    const linkedIds = this.#findSelectedLinks().map((link) => link.nodeId);
    this.#canvas.select([]);
    const unlinked = unlinkOutsideNodes(this.#store.graph, this.#canvas.viewId, linkedIds);
    this.#store.apply(deleteItems(unlinked, ids));
  }

  /** Add what is on the clipboard, centered on the mouse. */
  #paste(event) {
    const clip = isTyping() ? null : parseClip(event.clipboardData.getData("text/plain"));
    if (clip === null) {
      return;
    }

    event.preventDefault();
    const target = this.#findPasteSpot();
    const center = findClipCenter(clip);
    this.#add(clip, {
      x: Math.round(target.x - center.x),
      y: Math.round(target.y - center.y),
    });
  }

  /** Where on the drawing to paste: under the mouse, or else in the middle of the screen. */
  #findPasteSpot() {
    const area = document.getElementById("canvas").getBoundingClientRect();
    const isOnCanvas = this.#mouse !== null
      && this.#mouse.x >= area.left && this.#mouse.x <= area.right
      && this.#mouse.y >= area.top && this.#mouse.y <= area.bottom;

    return isOnCanvas
      ? this.#viewport.toDrawing(this.#mouse.x, this.#mouse.y)
      : this.#viewport.toDrawing(area.left + area.width / 2, area.top + area.height / 2);
  }

  /** Make a clip of the selection as it is shown now. */
  #makeClip() {
    const { view, boxes, selectedIds, viewId } = this.#canvas;
    const round = ({ x, y }) => ({ x: Math.round(x), y: Math.round(y) });
    const ends = new Map(shapeConnectors(view.connectors, boxes).map((shape) => (
      [shape.connector.id, { from: round(shape.start), to: round(shape.end) }]
    )));

    return makeClip(this.#store.graph, selectedIds, {
      source: this.#getFileName(),
      level: viewId,
      places: this.#canvas.findNodePositions(),
      ends,
      links: this.#findSelectedLinks(),
    });
  }

  /** Paste a clip onto the current level and select it, as one change. */
  #add(clip, offset) {
    const pasted = pasteClip(this.#store.graph, clip, {
      source: this.#getFileName(),
      level: this.#canvas.viewId,
      offset,
      viewPositions: this.#canvas.findNodePositions(),
      outsideIds: this.#canvas.view.stubs.map((stub) => stub.nodeId),
    });

    this.#store.apply(pasted.graph);
    this.#canvas.select(pasted.ids);
  }
}

/** True while a text field has the typing cursor. */
function isTyping() {
  return ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
}
