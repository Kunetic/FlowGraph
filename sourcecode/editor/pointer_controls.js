// Turns mouse actions on the drawing into selecting, dragging, renaming and opening.

const DRAG_THRESHOLD = 4;

/**
 * Listen to the mouse on the drawing.
 *
 * @param {SVGSVGElement} svg The drawing.
 * @param {object} actions What to do:
 *     getBoxes() gives the boxes on screen, onSelect(id) takes null for empty space,
 *     onDrag(id, position) shows a move, onDrop(id, position) keeps it,
 *     onCancel() drops it, onDoubleClick(id, isOnLabel) renames or opens,
 *     and onOpen(id) looks inside a node.
 */
export function watchPointer(svg, actions) {
  const findId = (event) => event.target.closest("[data-id]")?.getAttribute("data-id") ?? null;

  svg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) {
      return;
    }
    // Stops the browser from selecting page text while dragging.
    event.preventDefault();

    const id = findId(event);

    // The open button works on a single click and does not select or drag.
    if (event.target.closest("[data-open]") !== null) {
      actions.onOpen(id);
      return;
    }
    actions.onSelect(id);

    // Only nodes can be dragged. Lines have no box.
    const box = actions.getBoxes().get(id);
    if (box !== undefined) {
      followDrag(event, box, actions);
    }
  });

  svg.addEventListener("dblclick", (event) => {
    const isOnLabel = event.target.closest("[data-label]") !== null;
    actions.onDoubleClick(findId(event), isOnLabel);
  });
}

/** Follow the mouse until the button is released. */
function followDrag(start, box, actions) {
  const listeners = new AbortController();
  let position = null;

  const move = (event) => {
    const dx = event.clientX - start.clientX;
    const dy = event.clientY - start.clientY;

    // A shaky click should not count as a move.
    if (position === null && Math.hypot(dx, dy) < DRAG_THRESHOLD) {
      return;
    }
    position = { x: Math.round(box.x + dx), y: Math.round(box.y + dy) };
    actions.onDrag(box.id, position);
  };

  const finish = (event) => {
    listeners.abort();
    if (position === null) {
      return;
    }
    if (event.type === "pointerup") {
      actions.onDrop(box.id, position);
    } else {
      actions.onCancel();
    }
  };

  window.addEventListener("pointermove", move, { signal: listeners.signal });
  window.addEventListener("pointerup", finish, { signal: listeners.signal });
  window.addEventListener("pointercancel", finish, { signal: listeners.signal });
}
