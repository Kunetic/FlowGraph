// Draws the graph as SVG: boxes for nodes, then lines with arrows and labels.

import { shapeConnectors } from "./connector_shapes.js";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const MARGIN = 60;
const LABEL_LIFT = 9;

/**
 * Fill an SVG element with the graph.
 *
 * @param {SVGSVGElement} svg The element to draw in.
 * @param {object} graph A graph that passed the server's checks.
 * @param {Map<string, object>} boxes The node boxes from placeNodes().
 */
export function drawGraph(svg, graph, boxes) {
  fitToContent(svg, [...boxes.values()]);
  svg.replaceChildren(createArrowHead());

  // Lines go on top of the boxes so they stay visible inside containers.
  for (const box of boxes.values()) {
    svg.append(createNode(box));
  }
  for (const shape of shapeConnectors(graph.connectors, boxes)) {
    svg.append(createConnector(shape));
  }
}

/** Size the drawing so every box is on it. The page scrolls if it is large. */
function fitToContent(svg, boxes) {
  if (boxes.length === 0) {
    return;
  }

  // Positions may be negative, so measure from the leftmost and highest box.
  const left = Math.min(...boxes.map((box) => box.x)) - MARGIN;
  const top = Math.min(...boxes.map((box) => box.y)) - MARGIN;
  const width = Math.max(...boxes.map((box) => box.x + box.width)) + MARGIN - left;
  const height = Math.max(...boxes.map((box) => box.y + box.height)) + MARGIN - top;

  svg.setAttribute("viewBox", `${left} ${top} ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
}

/** Make the arrow tip that the lines share. */
function createArrowHead() {
  const marker = createElement("marker", {
    id: "arrow", viewBox: "0 0 10 10", refX: 10, refY: 5,
    markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse",
  });
  marker.append(createElement("path", { d: "M 0 0 L 10 5 L 0 10 z" }));

  return marker;
}

/** Make a box with its label. A container has its label at the top. */
function createNode(box) {
  const group = createElement("g", { class: box.isContainer ? "node container" : "node" });
  const rect = createElement("rect", {
    x: box.x, y: box.y, width: box.width, height: box.height, rx: 6,
  });
  const labelY = box.isContainer ? box.y + 16 : box.y + box.height / 2;
  group.append(rect, createText(box.label, box.x + box.width / 2, labelY));

  return group;
}

/** Make a line with its arrow tips and optional label. */
function createConnector({ connector, path, labelX, labelY }) {
  const group = createElement("g", { class: "connector" });
  const line = createElement("path", { d: path });
  const arrow = connector.arrow ?? "forward";

  // Without an arrow setting, the tip is at the "to" end only.
  if (arrow !== "none") {
    line.setAttribute("marker-end", "url(#arrow)");
  }
  if (arrow === "both") {
    line.setAttribute("marker-start", "url(#arrow)");
  }

  // The label sits just above the line, so it does not cover short lines.
  group.append(line, createText(connector.label ?? "", labelX, labelY - LABEL_LIFT));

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
