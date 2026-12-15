// Places the small square icons of a node's decorations in rows under its title.

export const ICON_SIZE = 36;
export const TITLE_HEIGHT = 28;
// Extra room under the title, when the box is tall enough for it.
export const TITLE_SPACING = 6;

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
 * The extra room under the title is given up when the box is made lower.
 *
 * @param {{x: number, y: number, width: number, height: number, icons: object[]}} box
 * @returns {{kind: string, index?: number, x: number, y: number}[]} Top left corners.
 */
export function placeIcons({ x, y, width, height, icons }) {
  const perRow = countPerRow(width);
  const spare = height - findIconHeight(icons.length, width);
  const top = y + TITLE_HEIGHT + Math.max(0, Math.min(TITLE_SPACING, spare));

  return icons.map((icon, number) => {
    const row = Math.floor(number / perRow);
    const inRow = Math.min(perRow, icons.length - row * perRow);
    const left = x + (width - (inRow * STEP - GAP)) / 2;

    return { ...icon, x: left + (number % perRow) * STEP, y: top + row * STEP };
  });
}

/** How many icons fit side by side. */
function countPerRow(width) {
  return Math.max(1, Math.floor((width - GAP) / STEP));
}
