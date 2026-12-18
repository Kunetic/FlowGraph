// Where lines that must attach to a given side of a box touch it.
// Ends on the same side of a box are spread evenly along it.
// On a side with a chosen end, the ends of fully automatic lines that reach the same side
// join in, so all of them are sorted together and do not cross.
// Sides with only automatic ends are left alone: those lines aim at the middle of the box.

import { findCenter, findSide } from "./box_geometry.js";

const ENDS = ["from", "to"];

// Which way each side faces, and along which axis its ends are spread.
const SIDES = {
  top: { normal: { x: 0, y: -1 }, axis: "x" },
  right: { normal: { x: 1, y: 0 }, axis: "y" },
  bottom: { normal: { x: 0, y: 1 }, axis: "x" },
  left: { normal: { x: -1, y: 0 }, axis: "y" },
};

/**
 * Check whether a line has a chosen side, which makes it a curve.
 *
 * @param {object} line A line of the view, with "fromSide" and "toSide".
 * @returns {boolean}
 */
export function hasChosenSide(line) {
  // A line from a node to itself needs both sides, or it stays an ordinary loop.
  if (line.from === line.to) {
    return line.fromSide !== undefined && line.toSide !== undefined;
  }

  return line.fromSide !== undefined || line.toSide !== undefined;
}

/**
 * Find the point of every line end that has a side, and of automatic ends that share one.
 *
 * @param {object[]} connectors The lines of the view, with "fromSide" and "toSide".
 * @param {Map<string, object>} boxes The boxes from placeNodes().
 * @returns {Map<string, {from?: object, to?: object}>} By line ID. Each end is
 *     {x, y, normal}, where normal points straight out from the side.
 */
export function findAttachPoints(connectors, boxes) {
  const groups = groupBySide(connectors, boxes);
  addAutomaticEnds(groups, connectors, boxes);
  const points = new Map();

  for (const { box, side, ends } of groups.values()) {
    // Order the ends like the places they lead to, so the lines do not cross.
    const { axis, normal } = SIDES[side];
    ends.sort((a, b) => a.target[axis] - b.target[axis] || a.id.localeCompare(b.id));

    ends.forEach(({ id, end }, index) => {
      const share = (index + 1) / (ends.length + 1);
      const entry = points.get(id) ?? {};
      entry[end] = { ...pointOnSide(box, side, share), normal };
      points.set(id, entry);
    });
  }

  return points;
}

/** Collect the chosen ends that share a side of a box. */
function groupBySide(connectors, boxes) {
  const groups = new Map();

  for (const line of connectors.filter(hasChosenSide)) {
    for (const end of ENDS.filter((name) => line[`${name}Side`] !== undefined)) {
      const side = line[`${end}Side`];
      const key = JSON.stringify([line[end], side]);
      const group = groups.get(key) ?? { box: boxes.get(line[end]), side, ends: [] };
      group.ends.push({ id: line.id, end, target: findOtherCenter(line, end, boxes) });
      groups.set(key, group);
    }
  }

  return groups;
}

/** Add the ends of automatic straight lines to the sides with chosen ends that they reach. */
function addAutomaticEnds(groups, connectors, boxes) {
  const isStraight = (line) => line.from !== line.to && !hasChosenSide(line);

  for (const line of connectors.filter(isStraight)) {
    for (const end of ENDS) {
      const box = boxes.get(line[end]);
      const target = findOtherCenter(line, end, boxes);
      // A free end is only a point, so it has no sides.
      const key = JSON.stringify([line[end], findSide(box, target)]);
      const group = box.isFree ? undefined : groups.get(key);
      group?.ends.push({ id: line.id, end, target });
    }
  }
}

/** Where a line heads from one end: its nearest control point, or the middle of its other box. */
function findOtherCenter(line, end, boxes) {
  if ((line.via?.length ?? 0) > 0) {
    return end === "from" ? line.via[0] : line.via.at(-1);
  }

  return findCenter(boxes.get(line[end === "from" ? "to" : "from"]));
}

/** The point a share of the way along one side of a box, from the top or the left. */
function pointOnSide({ x, y, width, height }, side, share) {
  if (side === "top" || side === "bottom") {
    return { x: x + width * share, y: side === "top" ? y : y + height };
  }

  return { x: side === "left" ? x : x + width, y: y + height * share };
}
