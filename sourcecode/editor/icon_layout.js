// Places the small square icons of a node's decorations on the box's lower edge.
// They form one row at the right end, half inside the box and half below it.

export const ICON_SIZE = 36;
// The part of an icon that is inside the box. The label stays above it.
export const ICON_INSIDE = ICON_SIZE / 2;

const GAP = 6;
const STEP = ICON_SIZE + GAP;
// Room between the last icon and the box's right end.
const RIGHT_INSET = 10;

/**
 * The width a box needs to hold its row of icons.
 *
 * @param {number} count How many icons.
 * @returns {number} In pixels. 0 without icons.
 */
export function findIconRowWidth(count) {
  return count === 0 ? 0 : findIconRowReach(count) + RIGHT_INSET;
}

/**
 * How far the row of icons reaches in from the box's right end.
 *
 * @param {number} count How many icons.
 * @returns {number} In pixels. 0 without icons.
 */
export function findIconRowReach(count) {
  return count === 0 ? 0 : count * STEP - GAP + RIGHT_INSET;
}

/**
 * Choose where each icon of a box goes: in a row on the lower edge, ending near the right end.
 *
 * @param {{x: number, y: number, width: number, height: number, icons: object[]}} box
 * @returns {{kind: string, index?: number, x: number, y: number}[]} Top left corners.
 */
export function placeIcons({ x, y, width, height, icons }) {
  const left = x + width - findIconRowReach(icons.length);
  const top = y + height - ICON_SIZE / 2;

  return icons.map((icon, number) => ({ ...icon, x: left + number * STEP, y: top }));
}
