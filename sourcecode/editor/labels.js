// Titles of nodes and lines have a limit, so they cannot stretch the drawing.
// The page only lets you type this much. A longer one from a file is shown shortened.

export const LABEL_LIMIT = 30;

/**
 * Cut a label down to what is shown.
 *
 * @param {string} label The whole label.
 * @returns {string} The label, ending with "…" if it was too long.
 */
export function shortenLabel(label) {
  // Counting characters this way never cuts an emoji in half.
  const characters = [...label];
  if (characters.length <= LABEL_LIMIT) {
    return label;
  }

  return `${characters.slice(0, LABEL_LIMIT - 1).join("")}…`;
}
