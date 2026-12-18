// Works out where every box of a view goes and how big it is.
// A box grows with its label up to a set width. A longer label wraps and makes the box taller.
// A label is centered in its box, with or without decorations. Their icons sit on the lower edge.
// A label that would reach the icons gets room above and below, so it stays clear of them.
// A node with a saved position stays there.
// A node without one goes in a simple row below the others.
// If no node has one, they are all arranged along their lines, outside nodes included.
// Otherwise stubs for outside nodes stand left and right of everything else, until moved.
// The free end of a line is a box without size.

import { layoutNodes } from "./auto_layout.js";
import { findIconRowReach, findIconRowWidth, ICON_INSIDE } from "./icon_layout.js";

const BOX_WIDTH = 120;
// A box grows no wider than this for its label.
const MAX_BOX_WIDTH = 300;
const BOX_HEIGHT = 48;
const MINIMUM_WIDTH = 48;
const MINIMUM_HEIGHT = 32;
// Extra room above and below a label, unless the box is made lower.
const LABEL_SPACING = 6;
// The least room between a label and the icons beside it.
const ICON_GAP = 6;
// Room between a label and the edges of its box, sideways and above and below.
export const LABEL_PADDING = { x: 16, y: 5 };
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
 * @param {(text: string, maxWidth: number) => {width: number, height: number}} measureLabel
 *     Gives the room a label takes when it may be at most maxWidth wide, in pixels.
 * @returns {Map<string, {id: string, x: number, y: number, width: number, height: number,
 *     label: string, isContainer?: boolean, side?: string, isFree?: boolean}>}
 *     A box per ID, in pixels.
 */
export function placeNodes(view, layout, measureLabel) {
  const isArranged = !view.nodes.some((node) => Object.hasOwn(layout, node.id));
  const size = (item, x, y, saved) => sizeBox(item, { x, y }, saved, measureLabel);
  const [nodeBoxes, stubBoxes] = isArranged
    ? arrangeView(view, size)
    : placeSaved(view, layout, size);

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
function placeViewNodes(nodes, layout, size) {
  const isSaved = (node) => Object.hasOwn(layout, node.id);

  const saved = nodes.filter(isSaved)
    .map((node) => size(node, layout[node.id].x, layout[node.id].y, layout[node.id]));

  // Start the row below the lowest saved box.
  const rowTop = saved.length > 0
    ? Math.max(...saved.map((box) => box.y + box.height)) + GAP
    : 0;
  let nextLeft = 0;
  const row = nodes.filter((node) => !isSaved(node)).map((node) => {
    const box = size(node, nextLeft, rowTop);
    nextLeft += box.width + GAP;
    return box;
  });

  return [...saved, ...row];
}

/** Place a level that has saved positions. Gives the node boxes and the stub boxes. */
function placeSaved(view, layout, size) {
  const nodeBoxes = placeViewNodes(view.nodes, layout, size);

  return [nodeBoxes, placeStubs(view.stubs, nodeBoxes, size)];
}

/** Lay out a level without saved positions. A stub that was moved stays where it was put. */
function arrangeView({ nodes, stubs, connectors }, size) {
  const boxes = [...nodes, ...stubs].map((item) => size(item, 0, 0));
  const positions = layoutNodes(boxes, connectors);
  const placed = boxes.map((box) => ({ ...box, ...positions.get(box.id), ...box.saved }));

  return [placed.slice(0, nodes.length), placed.slice(nodes.length)];
}

/** Put moved stubs where they were put, and the others in a column on their own side. */
function placeStubs(stubs, nodeBoxes, size) {
  const isEmpty = nodeBoxes.length === 0;
  const left = isEmpty ? 0 : Math.min(...nodeBoxes.map((box) => box.x));
  const right = isEmpty ? 0 : Math.max(...nodeBoxes.map((box) => box.x + box.width));
  const top = isEmpty ? 0 : Math.min(...nodeBoxes.map((box) => box.y));

  // Each side fills up from the top.
  const nextTop = { left: top, right: top };

  return stubs.map((stub) => {
    const box = size(stub, right + STUB_GAP, nextTop[stub.side]);
    if (stub.side === "left") {
      box.x = left - STUB_GAP - box.width;
    }
    // A moved stub still takes up its slot, so the others do not jump.
    nextTop[stub.side] += box.height + PADDING;
    return { ...box, ...stub.saved };
  });
}

/** Make a box of the saved size, or one that fits its label. It is never too small for it. */
function sizeBox(item, { x, y }, saved = {}, measureLabel) {
  // Without a saved width, the box fits the label on as few lines as the widest box allows.
  const sides = 2 * LABEL_PADDING.x;
  const widest = measureLabel(item.label, MAX_BOX_WIDTH - sides);
  const labelWidth = widest.width + sides;

  // It is never narrower than its row of icons.
  const count = item.icons?.length ?? 0;
  const reach = findIconRowReach(count);
  const minWidth = Math.max(MINIMUM_WIDTH, Math.min(labelWidth, BOX_WIDTH), findIconRowWidth(count));

  // Unless made narrower, it leaves room for the centered label left of the icons.
  const besideIcons = widest.width + 2 * (reach + ICON_GAP);
  const clearWidth = count > 0 ? Math.min(besideIcons, MAX_BOX_WIDTH) : 0;
  const usualWidth = Math.max(BOX_WIDTH, labelWidth, clearWidth);
  const width = Math.max(minWidth, saved.width ?? usualWidth);

  // A label that reaches the icons gets their inside part free above and below it.
  const label = measureLabel(item.label, width - sides);
  const reachesIcons = count > 0 && (width + label.width) / 2 + ICON_GAP > width - reach;
  const iconRoom = reachesIcons ? 2 * ICON_INSIDE : 0;
  const minHeight = Math.max(MINIMUM_HEIGHT, label.height + 2 * LABEL_PADDING.y + iconRoom);
  const usualHeight = Math.max(BOX_HEIGHT, minHeight + 2 * LABEL_SPACING);
  const height = Math.max(minHeight, saved.height ?? usualHeight);

  return { ...item, x, y, width, height, minWidth, minHeight };
}
