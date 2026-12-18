// Draws the graph as SVG: boxes for nodes, then lines with arrows and labels.

import { hasArrow } from "./arrows.js";
import { ARROW_LENGTH, shapeConnectors } from "./connector_shapes.js";
import { ICON_SIZE, placeIcons } from "./icon_layout.js";
import { showMarkdown } from "./markdown_view.js";
import { LABEL_PADDING } from "./node_placement.js";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
// The distance between the lines of a label, as a share of the font size.
const LINE_SPACING = 1.2;
const HANDLE_RADIUS = 6;
const CONTROL_RADIUS = 5;
// What each kind of icon is called and looks like, drawn in a square of 24 and scaled to fit.
const ICONS = {
  text: { name: "Text", shape: "M6 7H18M6 12H18M6 17H13" },
  // Three small nodes joined by lines.
  graph: {
    name: "Open graph",
    shape: "M4.5 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0"
      + "M14.5 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0"
      + "M9.5 17a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0"
      + "M9.5 8H14.5M8.2 10.2L10.8 14.8M15.8 10.2L13.2 14.8",
  },
  unknown: { name: "Unknown kind", shape: "M9 9a3 3 0 1 1 3 4v2M12 18v.5" },
};
const RESIZE_ZONE = 8;
const ICON_DRAWING_SIZE = 24;
const ICON_CORNER = 5;

/**
 * Fill an SVG element with one view of the graph.
 *
 * @param {SVGSVGElement} svg The element to draw in.
 * @param {object[]} connectors The lines of the view.
 * @param {Map<string, object>} boxes The boxes from placeNodes().
 * @param {{selectedIds: Set<string>, selectedIcon: ?object, selectedControl: ?object}} options
 *     What to highlight.
 * @returns {object[]} The shapes of the lines, from shapeConnectors().
 */
export function drawGraph(svg, connectors, boxes, { selectedIds, selectedIcon, selectedControl }) {
  svg.replaceChildren(createArrowHead());

  // Lines go behind the boxes. Their labels and handles go on top, to stay usable.
  const shapes = shapeConnectors(connectors, boxes);
  const drawn = shapes.map(createConnector);
  const nodes = [...boxes.values()].filter((box) => !box.isFree).map(createNode);
  svg.append(...drawn.map((parts) => parts.line), ...nodes, ...drawn.map((parts) => parts.top));
  markSelected(svg, selectedIds, selectedIcon, selectedControl);

  return shapes;
}

/**
 * Highlight nodes, connectors and a decoration without redrawing.
 *
 * @param {SVGSVGElement} svg The drawing.
 * @param {Set<string>} selectedIds What to highlight.
 * @param {?{nodeId: string, index: number|"graph"}} selectedIcon A decoration to highlight.
 * @param {?{lineId: string, index: number}} [selectedControl] A control point to highlight.
 */
export function markSelected(svg, selectedIds, selectedIcon, selectedControl = null) {
  for (const element of svg.querySelectorAll("[data-id], [data-stub]")) {
    const id = element.getAttribute("data-id") ?? element.getAttribute("data-stub");
    element.classList.toggle("selected", selectedIds.has(id));
  }
  for (const icon of svg.querySelectorAll(".icon[data-index]")) {
    const isSelected = icon.closest("[data-id]").getAttribute("data-id") === selectedIcon?.nodeId
      && icon.getAttribute("data-index") === String(selectedIcon.index);
    icon.classList.toggle("selected", isSelected);
  }
  for (const handle of svg.querySelectorAll(".handle[data-via]")) {
    const lineId = handle.closest("[data-id]").getAttribute("data-id");
    const isSelected = lineId === selectedControl?.lineId
      && handle.getAttribute("data-via") === String(selectedControl.index);
    handle.classList.toggle("chosen", isSelected);
  }
}

/** Make the arrow tip that the lines share. */
function createArrowHead() {
  const marker = createElement("marker", {
    // The line ends at the base of the triangle, so the tip stays sharp.
    id: "arrow", viewBox: "0 0 10 10", refX: 0, refY: 5,
    markerWidth: ARROW_LENGTH, markerHeight: ARROW_LENGTH, markerUnits: "userSpaceOnUse", orient: "auto-start-reverse",
  });
  marker.append(createElement("path", { d: "M 0 0 L 10 5 L 0 10 z" }));

  return marker;
}

/**
 * Highlight the node a dragged line end would attach to.
 *
 * @param {SVGSVGElement} svg The drawing.
 * @param {?string} boxId The node or stub under the mouse, or null.
 */
export function markDropTarget(svg, boxId) {
  for (const element of svg.querySelectorAll("[data-box]")) {
    element.classList.toggle("drop-target", element.getAttribute("data-box") === boxId);
  }
}

/** Make a box with its label and the icons of its decorations. */
function createNode(box) {
  const kind = box.side ? "node stub" : "node";
  const group = createElement("g", { class: kind, "data-box": box.id });
  const rect = createElement("rect", {
    class: "box", x: box.x, y: box.y, width: box.width, height: box.height, rx: 6,
  });
  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  group.append(rect);

  // Stubs get no data-id, as they stand for nodes elsewhere and cannot be renamed.
  if (box.side) {
    group.setAttribute("data-stub", box.id);
    group.append(createText(box.label, centerX, centerY));
    return group;
  }

  group.setAttribute("data-id", box.id);
  // The label is centered in the whole box. The box is sized to keep it clear of the icons.
  group.append(createNodeLabel(box.label, box), ...createResizeZones(box));
  // Icons come last, so they win where they overlap the resize strips.
  group.append(...placeIcons(box).map(createIcon));

  return group;
}

/** Make invisible strips along the edges and squares on the corners for resizing. */
function createResizeZones({ x, y, width, height }) {
  const half = RESIZE_ZONE / 2;
  const left = x - half;
  const right = x + width - half;
  const top = y - half;
  const bottom = y + height - half;

  // Corners come last, so they win where they overlap the edges.
  const zones = [
    ["n", x, top, width, RESIZE_ZONE], ["s", x, bottom, width, RESIZE_ZONE],
    ["w", left, y, RESIZE_ZONE, height], ["e", right, y, RESIZE_ZONE, height],
    ["nw", left, top], ["ne", right, top], ["sw", left, bottom], ["se", right, bottom],
  ];

  return zones.map(([edges, zoneX, zoneY, zoneWidth = RESIZE_ZONE, zoneHeight = RESIZE_ZONE]) => (
    createElement("rect", {
      class: "resize", "data-resize": edges,
      x: zoneX, y: zoneY, width: zoneWidth, height: zoneHeight,
    })
  ));
}

/**
 * Make a node's label as formatted text, centered in its area.
 * An empty one still has a spot to double-click.
 */
function createNodeLabel(content, { x, y, width, height }) {
  if (content === "") {
    return createLabel("", x + width / 2, y + height / 2);
  }

  // The frame keeps the label clear of the box's edges, and cuts off what does not fit.
  const area = createElement("foreignObject", { x, y, width, height });
  const frame = document.createElementNS(HTML_NAMESPACE, "div");
  frame.className = "label-frame";
  frame.style.padding = `${LABEL_PADDING.y}px ${LABEL_PADDING.x}px`;
  const label = document.createElementNS(HTML_NAMESPACE, "div");
  label.className = "node-label";
  label.setAttribute("data-label", "");
  showMarkdown(label, content, { keepBlankLines: true });

  frame.append(label);
  area.append(frame);

  return area;
}

/** Make a label that can be edited. An empty one still has a spot to double-click. */
function createLabel(content, x, y) {
  const label = content === ""
    ? createElement("rect", { class: "placeholder", x: x - 30, y: y - 9, width: 60, height: 18 })
    : createText(content, x, y);
  label.setAttribute("data-label", "");

  return label;
}

/** Make the small square button for one decoration. */
function createIcon({ kind, index, x, y }) {
  const { name, shape } = ICONS[kind];
  const scale = ICON_SIZE / ICON_DRAWING_SIZE;
  const icon = createElement("g", { class: "icon", "data-icon": kind, "data-index": index });
  // The nested graph's icon opens it on a click.
  if (kind === "graph") {
    icon.setAttribute("data-open", "");
  }
  const tip = createElement("title", {});
  tip.textContent = name;

  icon.append(
    tip,
    createElement("rect", {
      x, y, width: ICON_SIZE, height: ICON_SIZE, rx: ICON_CORNER * scale,
    }),
    createElement("path", { d: shape, transform: `translate(${x} ${y}) scale(${scale})` }),
  );

  return icon;
}

/** Make a line in two parts: what goes behind the nodes, and what goes on top. */
function createConnector({ connector, path, start, end, labelX, labelY }) {
  const line = createElement("path", { d: path, class: "line" });
  if (hasArrow(connector, "to")) {
    line.setAttribute("marker-end", "url(#arrow)");
  }
  if (hasArrow(connector, "from")) {
    line.setAttribute("marker-start", "url(#arrow)");
  }

  // A summary line cannot be selected or changed, so it has no ID, label or handles.
  if (connector.isSummary) {
    const summary = createElement("g", { class: "connector summary" });
    summary.append(line);
    return { line: summary, top: createElement("g", {}) };
  }

  const attributes = { class: "connector", "data-id": connector.id };
  const behind = createElement("g", attributes);
  const top = createElement("g", attributes);
  // A wide invisible copy of the line makes it easier to click.
  const clickArea = createElement("path", { d: path, class: "hit" });

  behind.append(clickArea, line);
  // The label is centered on the line. Its white edge hides the line behind the text.
  top.append(createLabel(connector.label ?? "", labelX, labelY));
  top.append(createHandle("from", start), createHandle("to", end));
  top.append(...(connector.via ?? []).map(createControlHandle));
  showHandlesOnHover(top, [behind, top]);

  return { line: behind, top };
}

/** Show a line's handles while the mouse is on any part of it. */
function showHandlesOnHover(top, parts) {
  for (const part of parts) {
    part.addEventListener("pointerenter", () => top.classList.add("hovered"));
    part.addEventListener("pointerleave", () => top.classList.remove("hovered"));
  }
}

/** Make the dot at a line end that you can drag. */
function createHandle(endName, point) {
  return createElement("circle", {
    class: "handle", "data-end": endName, cx: point.x, cy: point.y, r: HANDLE_RADIUS,
  });
}

/** Make the dot of a control point, which can be dragged and selected. */
function createControlHandle(point, index) {
  return createElement("circle", {
    class: "handle control", "data-via": index, cx: point.x, cy: point.y, r: CONTROL_RADIUS,
  });
}

/**
 * Make a piece of text, centered on a point. textContent keeps labels from being read as markup.
 * Text with line breaks becomes a block of lines.
 */
function createText(content, x, y) {
  const text = createElement("text", { x, y });
  const lines = content.split("\n");
  if (lines.length === 1) {
    text.textContent = content;
    return text;
  }

  // The first line moves up, so the middle of the block is on the point.
  const linesAbove = (lines.length - 1) / 2;
  lines.forEach((line, index) => {
    const shift = index === 0 ? -linesAbove * LINE_SPACING : LINE_SPACING;
    const span = createElement("tspan", { x, dy: `${shift}em` });
    // An empty line needs a character, or it takes no room.
    span.textContent = line === "" ? "\u00a0" : line;
    text.append(span);
  });

  return text;
}

/** Make an SVG element with the given attributes. */
function createElement(name, attributes) {
  const element = document.createElementNS(SVG_NAMESPACE, name);

  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }

  return element;
}
