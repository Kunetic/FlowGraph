// Owns what is on the canvas: the level being viewed, its boxes and the selection.

import { drawPath } from "./breadcrumb.js";
import { measureLabel } from "./label_measure.js";
import { placeNodes } from "./node_placement.js";
import { drawGraph, markDropTarget, markSelected } from "./svg_renderer.js";
import { buildView } from "./view_builder.js";

const SUMMARIES_KEY = "flowgraph.showSummaries";

export class CanvasView {
  #svg;
  #viewport;
  #pathElement;
  #view = null;
  #boxes = new Map();
  #selectedIds = new Set();
  #selectedIcon = null;
  #selectedControl = null;
  // The lines as last drawn, by ID.
  #shapes = new Map();
  // Where nodes without a saved position were first put, by level.
  // This keeps them still while you edit a level that was arranged automatically.
  #firstPlaces = new Map();
  #selectionListener = () => {};
  // Lines from inside closed boxes. Kept in the browser, as it is a view choice.
  #showSummaries = localStorage.getItem(SUMMARIES_KEY) !== "false";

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

  /** The IDs of the selected nodes, stubs and connectors. */
  get selectedIds() {
    return this.#selectedIds;
  }

  /** The selected decoration as {nodeId, index}, or null. */
  get selectedIcon() {
    return this.#selectedIcon;
  }

  /** The selected control point as {lineId, index}, or null. Its line is selected too. */
  get selectedControl() {
    return this.#selectedControl;
  }

  /** Whether lines from inside closed boxes are shown. */
  get showSummaries() {
    return this.#showSummaries;
  }

  /**
   * Show or hide the lines from inside closed boxes, and remember the choice.
   *
   * @param {object} graph The graph to draw again.
   * @param {boolean} isShown
   */
  setShowSummaries(graph, isShown) {
    this.#showSummaries = isShown;
    localStorage.setItem(SUMMARIES_KEY, String(isShown));
    this.render(graph);
  }

  /** The node being looked inside, or null at the top level. */
  get viewId() {
    return this.#view.path.at(-1)?.id ?? null;
  }

  /** Draw the level of the graph that the page address asks for. */
  render(graph) {
    const openId = new URLSearchParams(window.location.hash.slice(1)).get("open");
    this.#view = buildView(graph, openId, { showSummaries: this.#showSummaries });
    this.#boxes = this.#placeBoxes(graph.layout ?? {});

    // The selected decoration may be gone, for example after an undo.
    const icon = this.#selectedIcon;
    const icons = icon === null ? [] : this.#boxes.get(icon.nodeId)?.icons ?? [];
    if (icon !== null && !icons.some((item) => item.index === icon.index)) {
      this.select([]);
    }

    // So may a selected control point.
    const control = this.#selectedControl;
    const line = this.#view.connectors.find((item) => item.id === control?.lineId);
    if (control !== null && (line?.via?.length ?? 0) <= control.index) {
      this.select([...this.#selectedIds]);
    }

    // So may a selected node, stub or line.
    const shown = new Set([...this.#boxes.keys(), ...this.#view.connectors.map(({ id }) => id)]);
    if ([...this.#selectedIds].some((id) => !shown.has(id))) {
      this.select([...this.#selectedIds].filter((id) => shown.has(id)));
    }

    drawPath(this.#pathElement, this.#view.path);
    this.draw(this.#view.connectors, this.#boxes);
  }

  /** Bring a node on screen, if it is not there already. */
  reveal(nodeId) {
    const node = this.#svg.querySelector(`[data-box="${CSS.escape(nodeId)}"]`);
    const area = node.getBoundingClientRect();
    const screen = this.#svg.getBoundingClientRect();
    const isInside = area.left >= screen.left && area.right <= screen.right
      && area.top >= screen.top && area.bottom <= screen.bottom;

    if (!isInside) {
      this.fit();
    }
  }

  /** Draw given lines and boxes, such as a preview while dragging. */
  draw(connectors, boxes) {
    const shapes = drawGraph(this.#svg, connectors, boxes, {
      selectedIds: this.#selectedIds,
      selectedIcon: this.#selectedIcon,
      selectedControl: this.#selectedControl,
    });
    this.#shapes = new Map(shapes.map((shape) => [shape.connector.id, shape]));
  }

  /**
   * The points a line passes as it is drawn: its start, its control points and its end.
   *
   * @param {string} lineId The line.
   * @returns {{x: number, y: number}[]} Empty if the line is not on screen.
   */
  findLineStops(lineId) {
    const shape = this.#shapes.get(lineId);
    if (shape === undefined) {
      return [];
    }

    return [shape.start, ...(shape.connector.via ?? []), shape.end];
  }

  /** Move to the remembered spot for this level. Call after render() when the level changed. */
  restoreCamera() {
    this.#viewport.show(this.viewId, this.#boxes);
  }

  /** Put the whole level on screen. */
  fit() {
    this.#viewport.fit(this.#boxes);
  }

  /** Highlight these nodes and connectors, and no others. */
  select(ids) {
    this.#changeSelection(new Set(ids), null);
  }

  /** Select one decoration of a node, and nothing else. */
  selectIcon(nodeId, index) {
    this.#changeSelection(new Set(), { nodeId, index });
  }

  /** Select one control point of a line, and the line with it. */
  selectControl(lineId, index) {
    this.#changeSelection(new Set([lineId]), null, { lineId, index });
  }

  /** Call a function with the selected decoration, or null, whenever the selection changes. */
  watchSelection(listener) {
    this.#selectionListener = listener;
  }

  /** List the nodes, stubs and connectors that are completely inside a rectangle of the window. */
  findIdsInside({ left, top, right, bottom }) {
    const shapes = this.#svg.querySelectorAll(".node rect.box, .connector[data-id] path.line");
    const isInside = (area) => area.left >= left && area.right <= right
      && area.top >= top && area.bottom <= bottom;

    return [...shapes].filter((shape) => isInside(shape.getBoundingClientRect()))
      .map((shape) => shape.closest("[data-box], [data-id]"))
      .map((item) => item.getAttribute("data-box") ?? item.getAttribute("data-id"));
  }

  /** Where the nodes of this level are now, by node ID. */
  findNodePositions() {
    return new Map(this.#view.nodes.map((node) => [node.id, this.#boxes.get(node.id)]));
  }

  /**
   * Show a decoration's icon centered on a point while it is dragged.
   *
   * @param {string} nodeId The node it is on.
   * @param {number} index Its place in the node's list.
   * @param {{x: number, y: number}} point Where it is, on the drawing.
   */
  moveIcon(nodeId, index, point) {
    const node = this.#svg.querySelector(`[data-id="${CSS.escape(nodeId)}"]`);
    const icon = node?.querySelector(`.icon[data-index="${index}"]`);
    if (icon === null || icon === undefined) {
      return;
    }

    // The node goes on top, so the icon is not hidden behind other nodes.
    const square = icon.querySelector("rect");
    const size = Number(square.getAttribute("width"));
    const dx = point.x - Number(square.getAttribute("x")) - size / 2;
    const dy = point.y - Number(square.getAttribute("y")) - size / 2;
    icon.setAttribute("transform", `translate(${dx} ${dy})`);
    this.#svg.append(node);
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

  /** Find a node at a position on the drawing, ignoring stubs and the given nodes. */
  findNodeAt({ x, y }, ignoredIds = new Set()) {
    return [...this.#boxes.values()].findLast((box) => !box.isFree && !box.side
      && !ignoredIds.has(box.id)
      && x >= box.x && x <= box.x + box.width
      && y >= box.y && y <= box.y + box.height);
  }

  /** Place the boxes of the view, remembering where unsaved nodes were first put. */
  #placeBoxes(layout) {
    const first = this.#firstPlaces.get(this.viewId) ?? {};
    const stubs = this.#view.stubs.map((stub) => ({ ...stub, saved: stub.saved ?? first[stub.id] }));
    const boxes = placeNodes({ ...this.#view, stubs }, { ...first, ...layout }, measureLabel);

    const unsaved = [
      ...this.#view.nodes.filter((node) => !Object.hasOwn(layout, node.id)),
      ...this.#view.stubs.filter((stub) => stub.saved === undefined),
    ];
    for (const { id } of unsaved) {
      const { x, y } = boxes.get(id);
      first[id] ??= { x, y };
    }
    this.#firstPlaces.set(this.viewId, first);

    return boxes;
  }

  /** Find the label of a node or connector on screen, as a position in the page. */
  findLabelCenter(id) {
    const label = this.#svg.querySelector(`[data-id="${CSS.escape(id)}"] [data-label]`);
    const area = label.getBoundingClientRect();

    return { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  }

  /** Keep and show a new selection. */
  #changeSelection(ids, icon, control = null) {
    this.#selectedIds = ids;
    this.#selectedIcon = icon;
    this.#selectedControl = control;
    markSelected(this.#svg, ids, icon, control);
    this.#selectionListener(icon);
  }
}
