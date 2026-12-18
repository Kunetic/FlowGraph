// Labels have a limit, so they cannot stretch the drawing.
// Line labels are one short line. Node labels may be longer, with Markdown and line breaks.
// The page only lets you type this much. A longer one from a file is shown shortened.

import { toPlainText } from "./markdown.js";

export const LABEL_LIMIT = 30;
export const NODE_LABEL_LIMIT = 500;

/**
 * Cut a label down to what is shown.
 *
 * @param {string} label The whole label.
 * @param {number} [limit] How many characters may be shown.
 * @returns {string} The label, ending with "…" if it was too long.
 */
export function shortenLabel(label, limit = LABEL_LIMIT) {
  // Counting characters this way never cuts an emoji in half.
  const characters = [...label];
  if (characters.length <= limit) {
    return label;
  }

  return `${characters.slice(0, limit - 1).join("")}…`;
}

/**
 * Make a short, plain name from a node label, for places with room for one line only.
 *
 * @param {string} label The node label, which may hold Markdown.
 * @returns {string} Its first line without Markdown signs, shortened.
 */
export function nameShortly(label) {
  return shortenLabel(toPlainText(label));
}
