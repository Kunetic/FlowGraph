// A floating panel with things you can drag onto the drawing.

import { makeMovable } from "./floating_panel.js";

const STORAGE_KEY = "flowgraph.palette-position";
const DEFAULT_POSITION = { x: 12, y: 60 };

/**
 * Make the palette movable and its items draggable.
 *
 * @param {HTMLElement} panel The palette. Items name their kind in data-kind.
 * @param {Element} canvas Where items can be dropped.
 * @param {{onStart: () => void, onMove: (kind: string, x: number, y: number) => void,
 *     onEnd: () => void,
 *     onDrop: (kind: string, x: number, y: number) => void}} actions
 */
export function watchPalette(panel, canvas, actions) {
  makeMovable(panel, STORAGE_KEY, DEFAULT_POSITION);

  panel.addEventListener("pointerdown", (event) => {
    const item = event.target.closest("[data-kind]");
    if (event.button === 0 && item !== null) {
      event.preventDefault();
      actions.onStart();
      dragItem(event, item, canvas, actions);
    }
  });
}

/** Carry a copy of an item with the mouse, and drop it if released on the drawing. */
function dragItem(start, item, canvas, { onMove, onEnd, onDrop }) {
  const ghost = document.createElement("div");
  ghost.className = "palette-ghost";
  ghost.textContent = item.textContent;
  const follow = (event) => {
    ghost.style.left = `${event.clientX}px`;
    ghost.style.top = `${event.clientY}px`;
  };
  follow(start);
  document.body.append(ghost);

  const move = (event) => {
    follow(event);
    onMove(item.dataset.kind, event.clientX, event.clientY);
  };

  followMouse(move, (event) => {
    ghost.remove();
    onEnd();
    const below = document.elementFromPoint(event.clientX, event.clientY);
    if (event.type === "pointerup" && canvas.contains(below)) {
      onDrop(item.dataset.kind, event.clientX, event.clientY);
    }
  });
}

/** Call move while the mouse moves, and end when the button is released. */
function followMouse(move, end) {
  const listeners = new AbortController();
  const finish = (event) => {
    listeners.abort();
    end(event);
  };

  window.addEventListener("pointermove", move, { signal: listeners.signal });
  window.addEventListener("pointerup", finish, { signal: listeners.signal });
  window.addEventListener("pointercancel", finish, { signal: listeners.signal });
}
