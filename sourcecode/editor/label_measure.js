// Finds out how much room a formatted node label takes.
// The label is laid out in a hidden element with the same style as on the drawing,
// so the size is exact. Sizes are remembered, as the same labels are measured on every redraw.

import { showMarkdown } from "./markdown_view.js";

const sizes = new Map();
let ruler = null;

/**
 * Measure a node label as it is shown.
 *
 * @param {string} text The label, which may hold Markdown.
 * @param {number} maxWidth The widest the text may get before it wraps, in pixels.
 * @returns {{width: number, height: number}} The room it takes, in pixels.
 */
export function measureLabel(text, maxWidth) {
  if (text === "") {
    return { width: 0, height: 0 };
  }

  const key = `${maxWidth}\n${text}`;
  if (!sizes.has(key)) {
    sizes.set(key, measureNow(text, maxWidth));
  }

  return sizes.get(key);
}

/** Lay the text out in the hidden element and read its size. */
function measureNow(text, maxWidth) {
  if (ruler === null) {
    ruler = document.createElement("div");
    ruler.className = "node-label measuring";
    document.body.append(ruler);
  }
  ruler.style.maxWidth = `${maxWidth}px`;
  showMarkdown(ruler, text, { keepBlankLines: true });
  const area = ruler.getBoundingClientRect();

  return { width: Math.ceil(area.width), height: Math.ceil(area.height) };
}
