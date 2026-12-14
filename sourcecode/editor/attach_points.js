// Where lines that must attach to a given side of a box touch it.
// Ends on the same side of a box are spread evenly along it.

const ENDS = ["from", "to"];

// Which way each side faces, and along which axis its ends are spread.
const SIDES = {
  top: { normal: { x: 0, y: -1 }, axis: "x" },
  right: { normal: { x: 1, y: 0 }, axis: "y" },
  bottom: { normal: { x: 0, y: 1 }, axis: "x" },
  left: { normal: { x: -1, y: 0 }, axis: "y" },
};

/**
 * Find the point of every line end that has a side.
 *
 * @param {object[]} connectors The lines of the view, with "fromSide" and "toSide".
 * @param {Map<string, object>} boxes The boxes from placeNodes().
 * @returns {Map<string, {from?: object, to?: object}>} By line ID. Each end is
 *     {x, y, normal}, where normal points straight out from the side.
 */
export function findAttachPoints(connectors, boxes) {
  const points = new Map();

  for (const { box, side, ends } of groupBySide(connectors, boxes)) {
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

/** Collect the ends that share a side of a box. */
function groupBySide(connectors, boxes) {
  const groups = new Map();

  for (const line of connectors) {
    // A line from a node to itself needs both sides, or it stays an ordinary loop.
    if (line.from === line.to && !(line.fromSide && line.toSide)) {
      continue;
    }
    for (const end of ENDS.filter((name) => line[`${name}Side`] !== undefined)) {
      const side = line[`${end}Side`];
      const key = JSON.stringify([line[end], side]);
      const group = groups.get(key) ?? { box: boxes.get(line[end]), side, ends: [] };
      const other = boxes.get(line[end === "from" ? "to" : "from"]);
      const target = { x: other.x + other.width / 2, y: other.y + other.height / 2 };
      group.ends.push({ id: line.id, end, target });
      groups.set(key, group);
    }
  }

  return [...groups.values()];
}

/** The point a share of the way along one side of a box, from the top or the left. */
function pointOnSide({ x, y, width, height }, side, share) {
  if (side === "top" || side === "bottom") {
    return { x: x + width * share, y: side === "top" ? y : y + height };
  }

  return { x: side === "left" ? x : x + width, y: y + height * share };
}
