// Copy, cut, paste and duplicate.
// The browser's own clipboard events are used, so the usual keys work on every system.

import { findClipCenter, pasteClip } from "./clip_paste.js";
import { makeClip, parseClip } from "./clipboard.js";
import { shapeConnectors } from "./connector_shapes.js";
import { deleteItems, findItem } from "./graph_edits.js";

const DUPLICATE_OFFSET = { x: 20, y: 20 };

export class ClipboardActions {
  #store;
  #canvas;
  #viewport;
  #getFileName;
  #mouse = null;

  /**
   * @param {import("./graph_store.js").GraphStore} store
   * @param {import("./canvas_view.js").CanvasView} canvas
   * @param {import("./viewport.js").Viewport} viewport
   * @param {() => string} getFileName Gives the name of the open file.
   */
  constructor(store, canvas, viewport, getFileName) {
    this.#store = store;
    this.#canvas = canvas;
    this.#viewport = viewport;
    this.#getFileName = getFileName;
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

  /** True if a node or line is selected. Outside nodes alone are not copied. */
  #hasSomethingToCopy() {
    return [...this.#canvas.selectedIds]
      .some((id) => findItem(this.#store.graph, id) !== undefined);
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
    this.#canvas.select([]);
    this.#store.apply(deleteItems(this.#store.graph, ids));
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
    });
  }

  /** Paste a clip onto the current level and select it, as one change. */
  #add(clip, offset) {
    const pasted = pasteClip(this.#store.graph, clip, {
      source: this.#getFileName(),
      level: this.#canvas.viewId,
      offset,
      viewPositions: this.#canvas.findNodePositions(),
    });

    this.#store.apply(pasted.graph);
    this.#canvas.select(pasted.ids);
  }
}

/** True while a text field has the typing cursor. */
function isTyping() {
  return ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
}
