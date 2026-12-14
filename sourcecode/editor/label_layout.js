// Keeps line labels from covering each other.
// A label that would land on an earlier one slides along its own line to a free spot.

// A rough size of the label text, which is enough to see whether two would touch.
const LETTER_WIDTH = 7;
const LABEL_HEIGHT = 15;
// The places to try, as a share of the way along the line. The middle is best.
const SHARES = [0.5, 0.35, 0.65, 0.22, 0.78];

/**
 * Choose a spot for the label of every line.
 *
 * @param {{connector: object, labelX: number, labelY: number,
 *     pointAt?: (share: number) => {x: number, y: number}}[]} shapes The shaped lines.
 *     A line without pointAt() keeps its label where it is.
 * @returns {object[]} The same shapes, with labelX and labelY moved where needed.
 */
export function spreadLabels(shapes) {
  const taken = [];

  return shapes.map((shape) => {
    const text = shape.connector.label ?? "";
    if (text === "") {
      return shape;
    }

    const width = text.length * LETTER_WIDTH;
    const spot = findFreeSpot(shape, width, taken);
    taken.push({ ...spot, width });

    return { ...shape, labelX: spot.x, labelY: spot.y };
  });
}

/** The first spot along a line where the label covers no other. Failing that, its usual one. */
function findFreeSpot({ labelX, labelY, pointAt }, width, taken) {
  const usual = { x: labelX, y: labelY };
  const spots = pointAt === undefined ? [usual] : SHARES.map(pointAt);
  const isFree = ({ x, y }) => taken.every((other) => (
    Math.abs(other.x - x) >= (other.width + width) / 2 || Math.abs(other.y - y) >= LABEL_HEIGHT
  ));

  return spots.find(isFree) ?? usual;
}
