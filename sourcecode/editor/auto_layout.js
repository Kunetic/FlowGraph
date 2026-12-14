// Arranges the nodes of a level the way a person would by hand.
// Each connected group starts out in columns, is improved one move at a time,
// and the groups are then packed together. The same graph always gives the same result.

import { placeInColumns } from "./layout_columns.js";
import { findRingStarts, improvePlaces, scorePlaces } from "./layout_search.js";

const GROUP_GAP = 140;
// The shape to aim for when packing groups, as width over height.
const SHAPE = 1.8;
// How many shapes of the largest loop to try starting from. Fewer for a large group,
// where each try takes longer.
const RING_STARTS = 12;
const LARGE_GROUP = 8;
const FEW_RING_STARTS = 2;

/**
 * Choose a position for every node.
 *
 * @param {{id: string, width: number, height: number}[]} boxes The nodes of one level.
 * @param {{from: string, to: string, arrow?: string}[]} connectors The lines of the level.
 *     Lines that lead to anything else are ignored.
 * @returns {Map<string, {x: number, y: number}>} Top left corners by node ID.
 */
export function layoutNodes(boxes, connectors) {
  const links = findLinks(boxes, connectors);
  const groups = findGroups(boxes, links).map((group) => arrangeGroup(group, links));

  return packGroups(groups);
}

/** The lines between these nodes, each turned so that its single arrow points at "to". */
function findLinks(boxes, connectors) {
  const ids = new Set(boxes.map((box) => box.id));

  return connectors
    .filter(({ from, to }) => from !== to && ids.has(from) && ids.has(to))
    .map(({ from, to, arrow }) => ({
      from: arrow === "tail" ? to : from,
      to: arrow === "tail" ? from : to,
      isOneWay: arrow === undefined || arrow === "tail",
    }));
}

/** Split the nodes into groups that are connected to each other. */
function findGroups(boxes, links) {
  const groupOf = new Map(boxes.map((box) => [box.id, new Set([box.id])]));

  for (const { from, to } of links) {
    const joined = new Set([...groupOf.get(from), ...groupOf.get(to)]);
    joined.forEach((id) => groupOf.set(id, joined));
  }

  return [...new Set(groupOf.values())]
    .map((ids) => boxes.filter((box) => ids.has(box.id)));
}

/**
 * Arrange one group. Moving one node at a time can get stuck, so it is tried from several
 * starts: flowing right, flowing down and with its largest loop set out. The neatest wins.
 */
function arrangeGroup(boxes, links) {
  const ids = new Set(boxes.map((box) => box.id));
  const own = links.filter((link) => ids.has(link.from));
  const columns = placeInColumns(boxes, own.map(({ from, to }) => [from, to]));
  const right = () => makeNodes(boxes, columns, own);
  // Turned on its side, columns become rows.
  const down = () => makeNodes(boxes, turn(columns), own);

  const starts = [right(), down()];
  const count = boxes.length > LARGE_GROUP ? FEW_RING_STARTS : RING_STARTS;
  for (let number = 0; number < count; number += 1) {
    const group = right();
    const move = findRingStarts(group.nodes, group.lines, count)[number];
    if (move !== undefined) {
      move.forEach(([node, spot]) => Object.assign(node, spot));
      starts.push(group);
    }
  }

  const tries = starts.map(({ nodes, lines }) => {
    improvePlaces(nodes, lines);
    return { nodes, score: scorePlaces(nodes, lines) };
  });

  return tries.sort((a, b) => a.score - b.score)[0].nodes;
}

/** Make movable nodes and the lines between them, at the places given. */
function makeNodes(boxes, places, links) {
  const nodes = boxes.map((box) => (
    { id: box.id, width: box.width, height: box.height, ...places.get(box.id) }
  ));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  // A node with a single line, leading into the graph, is a way in.
  const countLines = (id) => links.filter((link) => link.from === id || link.to === id).length;
  const lines = links.map((link) => ({
    from: byId.get(link.from),
    to: byId.get(link.to),
    isOneWay: link.isOneWay,
    isEntry: link.isOneWay && countLines(link.from) === 1,
  }));

  return { nodes, lines };
}

/** Swap the direction of the columns, so that they are rows. */
function turn(places) {
  return new Map([...places].map(([id, { x, y }]) => [id, { x: y * 1.6, y: x / 1.6 }]));
}

/** Put the groups in rows, the largest first, and give back top left corners. */
function packGroups(groups) {
  const blocks = groups.map(measure)
    .sort((a, b) => b.width * b.height - a.width * a.height);
  const area = blocks.reduce((sum, block) => (
    sum + (block.width + GROUP_GAP) * (block.height + GROUP_GAP)
  ), 0);
  const rowWidth = Math.max(Math.sqrt(area * SHAPE), ...blocks.map((block) => block.width));
  const positions = new Map();
  let [x, y, rowHeight] = [0, 0, 0];

  for (const { nodes, left, top, width, height } of blocks) {
    if (x > 0 && x + width > rowWidth) {
      [x, y, rowHeight] = [0, y + rowHeight + GROUP_GAP, 0];
    }
    for (const node of nodes) {
      positions.set(node.id, {
        x: Math.round(x + node.x - node.width / 2 - left),
        y: Math.round(y + node.y - node.height / 2 - top),
      });
    }
    x += width + GROUP_GAP;
    rowHeight = Math.max(rowHeight, height);
  }

  return positions;
}

/** Find the area a group covers. */
function measure(nodes) {
  const left = Math.min(...nodes.map((node) => node.x - node.width / 2));
  const top = Math.min(...nodes.map((node) => node.y - node.height / 2));
  const width = Math.max(...nodes.map((node) => node.x + node.width / 2)) - left;
  const height = Math.max(...nodes.map((node) => node.y + node.height / 2)) - top;

  return { nodes, left, top, width, height };
}
