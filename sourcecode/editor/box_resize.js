// The math for resizing a box by dragging one of its edges or corners.

import { findIconHeight } from "./icon_layout.js";

/**
 * Work out a box's new rectangle.
 * The opposite edge stays put, and the box never gets smaller than its minimum.
 *
 * @param {{x: number, y: number, width: number, height: number,
 *     minWidth: number, minHeight: number, titleHeight?: number}} box The box before dragging.
 * @param {string} edges Which edges move: any of n, s, e and w, such as "ne".
 * @param {number} dx How far the mouse moved right, in drawing units.
 * @param {number} dy How far the mouse moved down, in drawing units.
 * @returns {{x: number, y: number, width: number, height: number}}
 */
export function resizeBox(box, edges, dx, dy) {
  let left = box.x;
  let right = box.x + box.width;
  let top = box.y;
  let bottom = box.y + box.height;

  // Move only the edges that were grabbed.
  if (edges.includes("w")) {
    left = Math.min(left + dx, right - box.minWidth);
  }
  if (edges.includes("e")) {
    right = Math.max(right + dx, left + box.minWidth);
  }
  // A narrower box needs more rows for its icons, so it may have to be taller.
  const count = box.icons?.length ?? 0;
  const minHeight = count > 0 ? findIconHeight(count, right - left, box.titleHeight) : box.minHeight;
  if (edges.includes("n")) {
    top = Math.min(top + dy, bottom - minHeight);
  }
  if (edges.includes("s")) {
    bottom += dy;
  }
  bottom = Math.max(bottom, top + minHeight);

  return {
    x: Math.round(left),
    y: Math.round(top),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  };
}
