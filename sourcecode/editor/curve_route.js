// The course of a line that has to leave or arrive on a given side.
// It runs straight out from the side and bends toward the other end.
// If the other end is behind that side, the line goes around its own node first.
// A line from a node to itself goes around from one side to the other.

import { findCenter, findEdgePoint } from "./box_geometry.js";

// How far a curve runs straight out before it bends.
const REACH = { least: 40, most: 150, share: 0.4 };
// How far from a node a line passes when going around it.
const CLEARANCE = 30;
// Lines to places further to the side than this clear the node without help.
const NEARBY = 60;

/**
 * Work out the pieces of a curve.
 *
 * @param {object} fromBox The box the line starts at.
 * @param {object} toBox The box it ends at.
 * @param {{from?: object, to?: object}} sides The ends that have a side, from findAttachPoints().
 * @returns {{start: object, startControl: object, endControl: object, end: object}[]}
 *     One Bezier curve per piece, in order.
 */
export function findRoute(fromBox, toBox, { from, to }) {
  const first = from ?? findCenter(fromBox);
  const last = to ?? findCenter(toBox);

  // The places the line passes, each with the direction it travels there.
  const stops = [];
  const isLoop = fromBox === toBox && from !== undefined && to !== undefined;
  if (from) {
    stops.push({ point: from, heading: from.normal });
    stops.push(...(isLoop ? loopAround(fromBox, from, to) : goAround(fromBox, from, last, -1)));
  }
  if (to) {
    stops.push(...(isLoop ? [] : goAround(toBox, to, first, 1)));
    stops.push({ point: to, heading: flip(to.normal) });
  }

  // An end without a side starts at the edge that faces the next stop.
  if (!from) {
    stops.unshift(makeFreeStop(fromBox, stops[0], 1));
  }
  if (!to) {
    stops.push(makeFreeStop(toBox, stops.at(-1), -1));
  }

  return stops.slice(1).map((stop, index) => join(stops[index], stop));
}

/** The stop that leads a line past its own node, if the other end is behind the side. */
function goAround(box, { x, y, normal }, other, turn) {
  const center = findCenter(box);
  const isBehind = (other.x - x) * normal.x + (other.y - y) * normal.y < 0;
  const [along, size] = normal.x !== 0 ? ["y", box.height] : ["x", box.width];
  if (!isBehind || Math.abs(other[along] - center[along]) > size / 2 + NEARBY) {
    return [];
  }

  // Pass on whichever side of the node is nearer to the other end.
  const offset = (other[along] < center[along] ? -1 : 1) * (size / 2 + CLEARANCE);
  const point = { ...center, [along]: center[along] + offset };

  return [{ point, heading: { x: normal.x * turn, y: normal.y * turn } }];
}

/** The stop that takes a line from one side of a node to another side of the same node. */
function loopAround(box, { normal: out }, { normal: back }) {
  const turn = out.x * back.x + out.y * back.y;
  // Both ends on one side need no help.
  if (turn === 1) {
    return [];
  }

  // Opposite sides are joined below or right of the node, neighbours around their corner.
  const beside = out.x !== 0 ? { x: 0, y: 1 } : { x: 1, y: 0 };
  const toward = turn === -1 ? beside : { x: out.x + back.x, y: out.y + back.y };
  const center = findCenter(box);
  const point = {
    x: center.x + toward.x * (box.width / 2 + CLEARANCE),
    y: center.y + toward.y * (box.height / 2 + CLEARANCE),
  };
  // Around a corner, the line travels halfway between leaving one side and entering the other.
  const half = { x: (back.x - out.x) / Math.SQRT2, y: (back.y - out.y) / Math.SQRT2 };
  const heading = turn === -1 ? back : half;

  return [{ point, heading }];
}

/** The stop for an end without a side, heading along the line. */
function makeFreeStop(box, next, direction) {
  const reach = REACH.least;
  // Aim at the point the next stop's bend pulls toward.
  const pull = {
    x: next.point.x - next.heading.x * reach * direction,
    y: next.point.y - next.heading.y * reach * direction,
  };
  const point = findEdgePoint(box, findCenter(box), pull);
  const gap = Math.hypot(pull.x - point.x, pull.y - point.y) || 1;
  const heading = {
    x: ((pull.x - point.x) / gap) * direction, y: ((pull.y - point.y) / gap) * direction,
  };

  return { point, heading, isFree: true };
}

/** Make the Bezier curve between two stops. */
function join(start, end) {
  const gap = Math.hypot(end.point.x - start.point.x, end.point.y - start.point.y);
  const usual = Math.min(REACH.most, Math.max(REACH.least, gap * REACH.share));
  const control = (stop, direction) => {
    const reach = stop.isFree ? gap / 3 : usual;
    return {
      x: stop.point.x + stop.heading.x * reach * direction,
      y: stop.point.y + stop.heading.y * reach * direction,
    };
  };

  return {
    start: { x: start.point.x, y: start.point.y },
    startControl: control(start, 1),
    endControl: control(end, -1),
    end: { x: end.point.x, y: end.point.y },
  };
}

/** The opposite direction. */
function flip({ x, y }) {
  return { x: -x, y: -y };
}
