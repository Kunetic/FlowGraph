// Turns mouse actions on the drawing into selecting, dragging, resizing, panning,
// zooming and opening.

const DRAG_THRESHOLD = 4;
const ZOOM_SPEED = 0.0015;
const PIXELS_PER_LINE = 33;

/**
 * Listen to the mouse on the drawing.
 *
 * @param {SVGSVGElement} svg The drawing.
 * @param {object} actions What to do:
 *     getBoxes() gives the boxes on screen, getScale() the zoom level,
 *     onSelect(id) takes null for empty space,
 *     onDrag(id, position, x, y) shows a move, onDrop(id, position, x, y) keeps it,
 *     onEndDrag(id, end, x, y) and onEndDrop(id, end, x, y) do the same for a line end,
 *     onResize(id, edges, dx, dy) and onResizeDrop(id, edges, dx, dy) for a node's size,
 *     onCancel() drops it, onDoubleClick(id, isOnLabel) renames or opens,
 *     onOpen(id) looks inside a node, onPan(dx, dy) moves the view,
 *     and onZoom(clientX, clientY, factor) zooms.
 */
export function watchPointer(svg, actions) {
  svg.addEventListener("pointerdown", (event) => handlePress(event, actions));

  svg.addEventListener("dblclick", (event) => {
    const isOnLabel = event.target.closest("[data-label]") !== null;
    actions.onDoubleClick(findId(event), isOnLabel);
  });

  // Not passive, so the page itself does not scroll or zoom.
  svg.addEventListener("wheel", (event) => {
    event.preventDefault();
    const pixels = event.deltaMode === 1 ? event.deltaY * PIXELS_PER_LINE : event.deltaY;
    actions.onZoom(event.clientX, event.clientY, Math.exp(-pixels * ZOOM_SPEED));
  }, { passive: false });
}

/** Find which node or connector the mouse is on. */
function findId(event) {
  return event.target.closest("[data-id]")?.getAttribute("data-id") ?? null;
}

/** Decide what pressing the left button starts. */
function handlePress(event, actions) {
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

  const end = event.target.closest("[data-end]")?.getAttribute("data-end");
  if (end !== undefined) {
    followEndDrag(event, id, end, actions);
    return;
  }

  const edges = event.target.closest("[data-resize]")?.getAttribute("data-resize");
  if (edges !== undefined) {
    followResize(event, id, edges, actions);
    return;
  }

  // Nodes are dragged. Empty space, lines and stubs move the view.
  const box = actions.getBoxes().get(id);
  if (box === undefined) {
    followPan(event, actions);
  } else {
    followNodeDrag(event, box, actions);
  }
}

/** Move a node along with the mouse. */
function followNodeDrag(start, box, actions) {
  const positionFor = (event) => ({
    x: Math.round(box.x + (event.clientX - start.clientX) / actions.getScale()),
    y: Math.round(box.y + (event.clientY - start.clientY) / actions.getScale()),
  });

  followDrag(start, {
    move: (event) => actions.onDrag(box.id, positionFor(event), event.clientX, event.clientY),
    drop: (event) => actions.onDrop(box.id, positionFor(event), event.clientX, event.clientY),
    cancel: () => actions.onCancel(),
  });
}

/** Change a node's size along with the mouse. */
function followResize(start, id, edges, actions) {
  const distance = (event) => [
    (event.clientX - start.clientX) / actions.getScale(),
    (event.clientY - start.clientY) / actions.getScale(),
  ];

  followDrag(start, {
    move: (event) => actions.onResize(id, edges, ...distance(event)),
    drop: (event) => actions.onResizeDrop(id, edges, ...distance(event)),
    cancel: () => actions.onCancel(),
  });
}

/** Move one end of a line along with the mouse. */
function followEndDrag(start, id, end, actions) {
  followDrag(start, {
    move: (event) => actions.onEndDrag(id, end, event.clientX, event.clientY),
    drop: (event) => actions.onEndDrop(id, end, event.clientX, event.clientY),
    cancel: () => actions.onCancel(),
  });
}

/** Move the view along with the mouse. */
function followPan(start, actions) {
  let last = start;

  const pan = (event) => {
    actions.onPan(event.clientX - last.clientX, event.clientY - last.clientY);
    last = event;
  };

  followDrag(start, { move: pan, drop: pan, cancel: () => {} });
}

/** Follow the mouse until the button is released. A click without movement does nothing. */
function followDrag(start, { move, drop, cancel }) {
  const listeners = new AbortController();
  let hasMoved = false;

  const handleMove = (event) => {
    const distance = Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY);

    // A shaky click should not count as a drag.
    hasMoved = hasMoved || distance >= DRAG_THRESHOLD;
    if (hasMoved) {
      move(event);
    }
  };

  const finish = (event) => {
    listeners.abort();
    if (hasMoved) {
      (event.type === "pointerup" ? drop : cancel)(event);
    }
  };

  window.addEventListener("pointermove", handleMove, { signal: listeners.signal });
  window.addEventListener("pointerup", finish, { signal: listeners.signal });
  window.addEventListener("pointercancel", finish, { signal: listeners.signal });
}
