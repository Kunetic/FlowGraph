// Works out where every box of a view goes and how big it is.
// A node with decorations is taller, to make room for their icons.
// A node with a saved position stays there.
// A node without one goes in a simple row below the others.
// If no node has one, they are all arranged along their lines, outside nodes included.
// Otherwise stubs for outside nodes stand left and right of everything else, until moved.
// The free end of a line is a box without size.

import { layoutNodes } from "./auto_layout.js";
import { findIconHeight, TITLE_SPACING } from "./icon_layout.js";

const BOX_WIDTH = 120;
const BOX_HEIGHT = 48;
const MINIMUM_WIDTH = 48;
const MINIMUM_HEIGHT = 32;
const LETTER_WIDTH = 8;
const PADDING = 16;
const GAP = 60;
const STUB_GAP = 100;
const FREE_LINE_LENGTH = 100;

/**
 * Give every node, stub and free line end in a view a box on the drawing.
 *
 * @param {{nodes: object[], stubs: object[], freeEnds: object[], connectors: object[]}} view
 *     The result of buildView().
 * @param {object} layout Saved positions by node or connector ID.
 * @returns {Map<string, {id: string, x: number, y: number, width: number, height: number,
 *     label: string, isContainer?: boolean, side?: string, isFree?: boolean}>}
 *     A box per ID, in pixels.
 */
export function placeNodes(view, layout) {
  const isArranged = !view.nodes.some((node) => Object.hasOwn(layout, node.id));
  const [nodeBoxes, stubBoxes] = isArranged ? arrangeView(view) : placeSaved(view, layout);

  const boxes = new Map([...nodeBoxes, ...stubBoxes].map((box) => [box.id, box]));
  placeFreeEnds(view, layout, boxes);

  return boxes;
}

/** Add a box for each free line end, at its saved position or next to the other end. */
function placeFreeEnds(view, layout, boxes) {
  const connectors = new Map(view.connectors.map((connector) => [connector.id, connector]));

  view.freeEnds.forEach((freeEnd, index) => {
    const { id, connectorId, end } = freeEnd;
    const saved = Object.hasOwn(layout, connectorId) ? layout[connectorId][end] : undefined;
    const other = boxes.get(connectors.get(connectorId)[end === "to" ? "from" : "to"]);
    const point = saved ?? besideBox(other, end, index);

    boxes.set(id, {
      id, connectorId, end, x: point.x, y: point.y, width: 0, height: 0, label: "", isFree: true,
    });
  });
}

/** Choose a spot for a free end that has no saved position. */
function besideBox(other, end, index) {
  // Both ends are free, so spread such lines out underneath each other.
  if (other === undefined) {
    return { x: end === "from" ? 0 : FREE_LINE_LENGTH, y: index * PADDING };
  }

  const x = end === "to" ? other.x + other.width + FREE_LINE_LENGTH : other.x - FREE_LINE_LENGTH;

  return { x, y: other.y + other.height / 2 };
}

/** Put saved nodes where they belong, and the others in a row underneath. */
function placeViewNodes(nodes, layout) {
  const isSaved = (node) => Object.hasOwn(layout, node.id);

  const saved = nodes.filter(isSaved)
    .map((node) => sizeBox(node, layout[node.id].x, layout[node.id].y, layout[node.id]));

  // Start the row below the lowest saved box.
  const rowTop = saved.length > 0
    ? Math.max(...saved.map((box) => box.y + box.height)) + GAP
    : 0;
  let nextLeft = 0;
  const row = nodes.filter((node) => !isSaved(node)).map((node) => {
    const box = sizeBox(node, nextLeft, rowTop);
    nextLeft += box.width + GAP;
    return box;
  });

  return [...saved, ...row];
}

/** Place a level that has saved positions. Gives the node boxes and the stub boxes. */
function placeSaved(view, layout) {
  const nodeBoxes = placeViewNodes(view.nodes, layout);

  return [nodeBoxes, placeStubs(view.stubs, nodeBoxes)];
}

/** Lay out a level without saved positions. A stub that was moved stays where it was put. */
function arrangeView({ nodes, stubs, connectors }) {
  const boxes = [...nodes, ...stubs].map((item) => sizeBox(item, 0, 0));
  const positions = layoutNodes(boxes, connectors);
  const placed = boxes.map((box) => ({ ...box, ...positions.get(box.id), ...box.saved }));

  return [placed.slice(0, nodes.length), placed.slice(nodes.length)];
}

/** Put moved stubs where they were put, and the others in a column on their own side. */
function placeStubs(stubs, nodeBoxes) {
  const isEmpty = nodeBoxes.length === 0;
  const left = isEmpty ? 0 : Math.min(...nodeBoxes.map((box) => box.x));
  const right = isEmpty ? 0 : Math.max(...nodeBoxes.map((box) => box.x + box.width));
  const top = isEmpty ? 0 : Math.min(...nodeBoxes.map((box) => box.y));

  // Each side fills up from the top.
  const nextTop = { left: top, right: top };

  return stubs.map((stub) => {
    const box = sizeBox(stub, right + STUB_GAP, nextTop[stub.side]);
    if (stub.side === "left") {
      box.x = left - STUB_GAP - box.width;
    }
    // A moved stub still takes up its slot, so the others do not jump.
    nextTop[stub.side] += box.height + PADDING;
    return { ...box, ...stub.saved };
  });
}

/** Make a box of the saved size, or a standard one that is wide enough for its label. */
function sizeBox(item, x, y, saved = {}) {
  const labelWidth = item.label.length * LETTER_WIDTH + 2 * PADDING;
  const minWidth = Math.max(MINIMUM_WIDTH, labelWidth);

  const width = Math.max(minWidth, saved.width ?? BOX_WIDTH);

  const count = item.icons?.length ?? 0;
  const minHeight = count > 0 ? findIconHeight(count, width) : MINIMUM_HEIGHT;
  const usualHeight = count > 0 ? minHeight + TITLE_SPACING : BOX_HEIGHT;
  const height = Math.max(minHeight, saved.height ?? usualHeight);

  return { ...item, x, y, width, height, minWidth, minHeight };
}
