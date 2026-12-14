// Owns what part of the drawing is on screen, and remembers it for each level.

import { fitCamera, panCamera, toDrawing, zoomCamera } from "./camera.js";

const MARGIN = 60;

export class Viewport {
  #svg;
  #cameras = new Map();
  #viewId = null;
  #camera = { x: 0, y: 0, scale: 1 };

  /** @param {SVGSVGElement} svg The drawing area. */
  constructor(svg) {
    this.#svg = svg;
    window.addEventListener("resize", () => this.#apply());
  }

  /** Switch to a level. It is fitted on screen the first time. */
  show(viewId, boxes) {
    this.#viewId = viewId;
    const remembered = this.#cameras.get(viewId);

    if (remembered === undefined) {
      this.fit(boxes);
    } else {
      this.#camera = remembered;
      this.#apply();
    }
  }

  /** Put every box on screen. */
  fit(boxes) {
    const all = [...boxes.values()];
    const area = all.length === 0 ? { left: 0, top: 0, right: 0, bottom: 0 } : {
      left: Math.min(...all.map((box) => box.x)),
      top: Math.min(...all.map((box) => box.y)),
      right: Math.max(...all.map((box) => box.x + box.width)),
      bottom: Math.max(...all.map((box) => box.y + box.height)),
    };

    this.#camera = fitCamera(area, this.#svg.getBoundingClientRect(), MARGIN);
    this.#apply();
  }

  /** Move by a number of screen pixels. */
  pan(dx, dy) {
    this.#camera = panCamera(this.#camera, dx, dy);
    this.#apply();
  }

  /** Zoom around a position in the browser window. */
  zoom(clientX, clientY, factor) {
    this.#camera = zoomCamera(this.#camera, this.#toLocal(clientX, clientY), factor);
    this.#apply();
  }

  /** Turn a position in the browser window into a position on the drawing. */
  toDrawing(clientX, clientY) {
    return toDrawing(this.#camera, this.#toLocal(clientX, clientY));
  }

  /** Screen pixels per drawing unit. */
  get scale() {
    return this.#camera.scale;
  }

  /** Measure a window position from the top left of the drawing area. */
  #toLocal(clientX, clientY) {
    const area = this.#svg.getBoundingClientRect();

    return { x: clientX - area.left, y: clientY - area.top };
  }

  /** Show the current camera on screen and remember it. */
  #apply() {
    const { width, height } = this.#svg.getBoundingClientRect();
    const { x, y, scale } = this.#camera;

    this.#cameras.set(this.#viewId, this.#camera);
    this.#svg.setAttribute("viewBox", `${x} ${y} ${width / scale} ${height / scale}`);
  }
}
