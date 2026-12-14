// Places the small square icons of a node's decorations in rows under its title.

export const ICON_SIZE = 24;
export const TITLE_HEIGHT = 28;

const GAP = 6;
const STEP = ICON_SIZE + GAP;

/**
 * The height a node needs for its title and icons.
 *
 * @param {number} count How many icons.
 * @param {number} width The node's width.
 * @returns {number}
 */
export function findIconHeight(count, width) {
  const rows = Math.ceil(count / countPerRow(width));

  return TITLE_HEIGHT + rows * STEP + GAP;
}

/**
 * Choose where each icon of a box goes. Every row is centered.
 *
 * @param {{x: number, y: number, width: number, icons: object[]}} box
 * @returns {{kind: string, index?: number, x: number, y: number}[]} Top left corners.
 */
export function placeIcons({ x, y, width, icons }) {
  const perRow = countPerRow(width);

  return icons.map((icon, number) => {
    const row = Math.floor(number / perRow);
    const inRow = Math.min(perRow, icons.length - row * perRow);
    const left = x + (width - (inRow * STEP - GAP)) / 2;

    return { ...icon, x: left + (number % perRow) * STEP, y: y + TITLE_HEIGHT + row * STEP };
  });
}

/** How many icons fit side by side. */
function countPerRow(width) {
  return Math.max(1, Math.floor((width - GAP) / STEP));
}
