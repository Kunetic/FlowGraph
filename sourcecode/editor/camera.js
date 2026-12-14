// The math for looking at the drawing: where you are and how far you are zoomed in.
// A camera is {x, y, scale}. x and y are the drawing position in the top left corner of the screen.

const MINIMUM_SCALE = 0.1;
const MAXIMUM_SCALE = 4;

/**
 * Turn a position on the screen into a position on the drawing.
 *
 * @param {{x: number, y: number, scale: number}} camera
 * @param {{x: number, y: number}} point Pixels from the top left of the drawing area.
 * @returns {{x: number, y: number}}
 */
export function toDrawing(camera, point) {
  return { x: camera.x + point.x / camera.scale, y: camera.y + point.y / camera.scale };
}

/**
 * Move the drawing along with the mouse.
 *
 * @param {object} camera
 * @param {number} dx Pixels the mouse moved to the right.
 * @param {number} dy Pixels the mouse moved down.
 * @returns {object} The new camera.
 */
export function panCamera(camera, dx, dy) {
  return { ...camera, x: camera.x - dx / camera.scale, y: camera.y - dy / camera.scale };
}

/**
 * Zoom in or out while the spot under the mouse stays where it is.
 *
 * @param {object} camera
 * @param {{x: number, y: number}} point The mouse, in pixels from the top left.
 * @param {number} factor Above 1 zooms in, below 1 zooms out.
 * @returns {object} The new camera.
 */
export function zoomCamera(camera, point, factor) {
  const scale = Math.min(MAXIMUM_SCALE, Math.max(MINIMUM_SCALE, camera.scale * factor));
  const spot = toDrawing(camera, point);

  return { x: spot.x - point.x / scale, y: spot.y - point.y / scale, scale };
}

/**
 * Center an area on the screen, zooming out if it does not fit.
 *
 * @param {{left: number, top: number, right: number, bottom: number}} area On the drawing.
 * @param {{width: number, height: number}} screen Size of the drawing area in pixels.
 * @param {number} margin Free space to keep around the area.
 * @returns {object} The new camera.
 */
export function fitCamera(area, screen, margin) {
  const width = area.right - area.left + 2 * margin;
  const height = area.bottom - area.top + 2 * margin;
  const scale = Math.max(MINIMUM_SCALE, Math.min(1, screen.width / width, screen.height / height));

  return {
    x: (area.left + area.right) / 2 - screen.width / 2 / scale,
    y: (area.top + area.bottom) / 2 - screen.height / 2 / scale,
    scale,
  };
}
