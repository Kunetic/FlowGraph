// Tests for panning, zooming and fitting.

import assert from "node:assert/strict";
import { test } from "node:test";

import { fitCamera, panCamera, toDrawing, zoomCamera } from "../sourcecode/editor/camera.js";

const camera = { x: 10, y: 20, scale: 2 };

test("panning follows the mouse at any zoom level", () => {
  assert.deepEqual(panCamera(camera, 20, -40), { x: 0, y: 40, scale: 2 });
});

test("zooming keeps the spot under the mouse in place", () => {
  const mouse = { x: 100, y: 50 };

  const zoomed = zoomCamera(camera, mouse, 1.5);

  assert.equal(zoomed.scale, 3);
  assert.deepEqual(toDrawing(zoomed, mouse), toDrawing(camera, mouse));
});

test("zooming stops at its limits", () => {
  assert.equal(zoomCamera(camera, { x: 0, y: 0 }, 100).scale, 4);
  assert.equal(zoomCamera(camera, { x: 0, y: 0 }, 0.001).scale, 0.1);
});

test("fitting centers a small area without enlarging it", () => {
  const area = { left: 0, top: 0, right: 100, bottom: 100 };

  const fitted = fitCamera(area, { width: 500, height: 300 }, 10);

  assert.deepEqual(fitted, { x: -200, y: -100, scale: 1 });
});

test("fitting zooms out for a large area", () => {
  const area = { left: 0, top: 0, right: 980, bottom: 100 };

  assert.equal(fitCamera(area, { width: 500, height: 300 }, 10).scale, 0.5);
});
