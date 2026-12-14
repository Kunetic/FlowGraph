// Draws the graph as SVG: boxes for nodes, then lines with arrows and labels.

import { shapeConnectors } from "./connector_shapes.js";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const MARGIN = 60;
const LABEL_LIFT = 9;
const BUTTON_WIDTH = 18;
const BUTTON_HEIGHT = 16;

/**
 * Fill an SVG element with one view of the graph.
 *
 * @param {SVGSVGElement} svg The element to draw in.
 * @param {object[]} connectors The lines of the view.
 * @param {Map<string, object>} boxes The boxes from placeNodes().
 * @param {{selectedId: ?string, keepOrigin: boolean}} options
 *     Set keepOrigin when redrawing the same view, so the drawing does not shift around.
 */
export function drawGraph(svg, connectors, boxes, { selectedId, keepOrigin }) {
  fitToContent(svg, [...boxes.values()], keepOrigin);
  svg.replaceChildren(createArrowHead());

  // Lines go on top of the boxes so they stay visible.
  for (const box of boxes.values()) {
    svg.append(createNode(box));
  }
  for (const shape of shapeConnectors(connectors, boxes)) {
    svg.append(createConnector(shape));
  }
  markSelected(svg, selectedId);
}

/**
 * Highlight one node or connector without redrawing.
 *
 * @param {SVGSVGElement} svg The drawing.
 * @param {?string} selectedId What to highlight, or null for nothing.
 */
export function markSelected(svg, selectedId) {
  for (const element of svg.querySelectorAll("[data-id]")) {
    element.classList.toggle("selected", element.getAttribute("data-id") === selectedId);
  }
}

/** Size the drawing so every box is on it. The page scrolls if it is large. */
function fitToContent(svg, boxes, keepOrigin) {
  if (boxes.length === 0) {
    return;
  }
  const previous = keepOrigin ? svg.viewBox.baseVal : null;

  // Positions may be negative, so measure from the leftmost and highest box.
  // While editing, the corner only moves when something no longer fits.
  const left = Math.min(previous?.x ?? Infinity, ...boxes.map((box) => box.x - MARGIN));
  const top = Math.min(previous?.y ?? Infinity, ...boxes.map((box) => box.y - MARGIN));
  const shiftX = (previous?.x ?? left) - left;
  const shiftY = (previous?.y ?? top) - top;
  const width = Math.max(...boxes.map((box) => box.x + box.width)) + MARGIN - left;
  const height = Math.max(...boxes.map((box) => box.y + box.height)) + MARGIN - top;

  svg.setAttribute("viewBox", `${left} ${top} ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);

  // Scroll along if the corner moved, so things stay where they are on screen.
  window.scrollBy(shiftX, shiftY);
}

/** Make the arrow tip that the lines share. */
function createArrowHead() {
  const marker = createElement("marker", {
    id: "arrow", viewBox: "0 0 10 10", refX: 10, refY: 5,
    markerWidth: 10, markerHeight: 10, markerUnits: "userSpaceOnUse", orient: "auto-start-reverse",
  });
  marker.append(createElement("path", { d: "M 0 0 L 10 5 L 0 10 z" }));

  return marker;
}

/** Make a box with its label. A container also gets a button to open it. */
function createNode(box) {
  const kind = box.side ? "node stub" : box.isContainer ? "node container" : "node";
  const group = createElement("g", { class: kind });
  const rect = createElement("rect", {
    class: "box", x: box.x, y: box.y, width: box.width, height: box.height, rx: 6,
  });
  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  group.append(rect);

  // Stubs get no ID, so they cannot be selected or renamed.
  if (box.side) {
    group.append(createText(box.label, centerX, centerY));
    return group;
  }

  group.setAttribute("data-id", box.id);
  group.append(createLabel(box.label, centerX, centerY));
  if (box.isContainer) {
    group.append(createOpenButton(box));
  }

  return group;
}

/** Make a label that can be edited. An empty one still has a spot to double-click. */
function createLabel(content, x, y) {
  const label = content === ""
    ? createElement("rect", { class: "placeholder", x: x - 30, y: y - 9, width: 60, height: 18 })
    : createText(content, x, y);
  label.setAttribute("data-label", "");

  return label;
}

/** Make the small button in the corner that opens a container. */
function createOpenButton(box) {
  const button = createElement("g", { class: "open-button", "data-open": "" });
  const x = box.x + box.width - BUTTON_WIDTH - 4;
  const y = box.y + 4;

  button.append(
    createElement("rect", { x, y, width: BUTTON_WIDTH, height: BUTTON_HEIGHT, rx: 3 }),
    createText("▸", x + BUTTON_WIDTH / 2, y + BUTTON_HEIGHT / 2),
  );

  return button;
}

/** Make a line with its arrow tips and optional label. */
function createConnector({ connector, path, labelX, labelY }) {
  const group = createElement("g", { class: "connector", "data-id": connector.id });
  const line = createElement("path", { d: path, class: "line" });
  // A wide invisible copy of the line makes it easier to click.
  const clickArea = createElement("path", { d: path, class: "hit" });
  const arrow = connector.arrow ?? "forward";

  // Without an arrow setting, the tip is at the "to" end only.
  if (arrow !== "none") {
    line.setAttribute("marker-end", "url(#arrow)");
  }
  if (arrow === "both") {
    line.setAttribute("marker-start", "url(#arrow)");
  }

  // The label sits just above the line, so it does not cover short lines.
  group.append(clickArea, line, createLabel(connector.label ?? "", labelX, labelY - LABEL_LIFT));

  return group;
}

/** Make a piece of text. textContent keeps labels from being read as markup. */
function createText(content, x, y) {
  const text = createElement("text", { x, y });
  text.textContent = content;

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
