// Owns what is on the canvas: the level being viewed, its boxes and the selection.

import { drawPath } from "./breadcrumb.js";
import { placeNodes } from "./node_placement.js";
import { drawGraph, markDropTarget, markSelected } from "./svg_renderer.js";
import { buildView } from "./view_builder.js";

export class CanvasView {
  #svg;
  #viewport;
  #pathElement;
  #view = null;
  #boxes = new Map();
  #selectedId = null;

  /**
   * @param {SVGSVGElement} svg The drawing area.
   * @param {import("./viewport.js").Viewport} viewport
   * @param {HTMLElement} pathElement Where to show the path to the open node.
   */
  constructor(svg, viewport, pathElement) {
    this.#svg = svg;
    this.#viewport = viewport;
    this.#pathElement = pathElement;
  }

  get view() {
    return this.#view;
  }

  get boxes() {
    return this.#boxes;
  }

  get selectedId() {
    return this.#selectedId;
  }

  /** The node being looked inside, or null at the top level. */
  get viewId() {
    return this.#view.path.at(-1)?.id ?? null;
  }

  /** Draw the level of the graph that the page address asks for. */
  render(graph) {
    const openId = new URLSearchParams(window.location.hash.slice(1)).get("open");
    this.#view = buildView(graph, openId);
    this.#boxes = placeNodes(this.#view, graph.layout ?? {});

    drawPath(this.#pathElement, this.#view.path);
    this.draw(this.#view.connectors, this.#boxes);
  }

  /** Draw given lines and boxes, such as a preview while dragging. */
  draw(connectors, boxes) {
    drawGraph(this.#svg, connectors, boxes, { selectedId: this.#selectedId });
  }

  /** Move to the remembered spot for this level. Call after render() when the level changed. */
  restoreCamera() {
    this.#viewport.show(this.viewId, this.#boxes);
  }

  /** Put the whole level on screen. */
  fit() {
    this.#viewport.fit(this.#boxes);
  }

  /** Highlight a node or connector, or nothing. */
  select(id) {
    this.#selectedId = id;
    markSelected(this.#svg, id);
  }

  /** Where the nodes of this level are now, by node ID. */
  findNodePositions() {
    return new Map(this.#view.nodes.map((node) => [node.id, this.#boxes.get(node.id)]));
  }

  /** Highlight where a dragged line end would attach. */
  markDropTarget(boxId) {
    markDropTarget(this.#svg, boxId);
  }

  /** Find the node or stub at a position on the drawing, if there is one. */
  findBoxAt({ x, y }) {
    return [...this.#boxes.values()].find((box) => !box.isFree
      && x >= box.x && x <= box.x + box.width
      && y >= box.y && y <= box.y + box.height);
  }

  /** Find a node at a position on the drawing, ignoring stubs and one given node. */
  findNodeAt({ x, y }, ignoredId = null) {
    return [...this.#boxes.values()].findLast((box) => !box.isFree && !box.side
      && box.id !== ignoredId
      && x >= box.x && x <= box.x + box.width
      && y >= box.y && y <= box.y + box.height);
  }

  /** Find the label of a node or connector on screen, as a position in the page. */
  findLabelCenter(id) {
    const label = this.#svg.querySelector(`[data-id="${CSS.escape(id)}"] [data-label]`);
    const area = label.getBoundingClientRect();

    return { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  }
}
