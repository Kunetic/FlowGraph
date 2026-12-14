// Turns mouse actions on the drawing into selecting, dragging, resizing, panning,
// zooming and opening. Shift with the mouse changes what is selected.
// The right button opens a menu.

const DRAG_THRESHOLD = 4;
const ZOOM_SPEED = 0.0015;
const PIXELS_PER_LINE = 33;

/**
 * Listen to the mouse on the drawing.
 *
 * @param {SVGSVGElement} svg The drawing.
 * @param {object} actions What to do:
 *     getBoxes() gives the boxes on screen, getScale() the zoom level,
 *     onPress() is called first, onSelect(id) takes null for empty space,
 *     isInGroup(id) is true for one of several selected items,
 *     onToggle(id) and onSelectInside(rectangle) change the selection,
 *     onDrag(id, position, x, y) shows a move, onDrop(id, position, x, y) keeps it,
 *     onEndDrag(id, end, x, y) and onEndDrop(id, end, x, y) do the same for a line end,
 *     onResize(id, edges, dx, dy) and onResizeDrop(id, edges, dx, dy) for a node's size,
 *     onCancel() drops it, onDoubleClick(id, isOnLabel) renames or opens,
 *     onOpen(id) looks inside a node, onPan(dx, dy) moves the view,
 *     onContextMenu(id, x, y) shows the right click menu,
 *     and onZoom(clientX, clientY, factor) zooms.
 */
export function watchPointer(svg, actions) {
  svg.addEventListener("pointerdown", (event) => handlePress(event, actions));

  svg.addEventListener("dblclick", (event) => {
    if (event.shiftKey) {
      return;
    }
    const isOnLabel = event.target.closest("[data-label]") !== null;
    actions.onDoubleClick(findId(event), isOnLabel);
  });

  // Our own menu replaces the browser's.
  svg.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    actions.onContextMenu(findId(event), event.clientX, event.clientY);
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
  // On a Mac, Ctrl with a click is a right click.
  if (event.button !== 0 || event.ctrlKey) {
    return;
  }
  // Stops the browser from selecting page text while dragging.
  event.preventDefault();
  actions.onPress();
  const id = findId(event);

  if (event.shiftKey) {
    followSelectionBox(event, id, actions);
  } else if (event.target.closest("[data-open]") !== null) {
    // The open button works on a single click and does not select or drag.
    actions.onOpen(id);
  } else {
    startDrag(event, id, actions);
  }
}

/** Start dragging whatever is under the mouse. */
function startDrag(event, id, actions) {
  const end = event.target.closest("[data-end]")?.getAttribute("data-end");
  const edges = event.target.closest("[data-resize]")?.getAttribute("data-resize");
  if (end !== undefined) {
    actions.onSelect(id);
    followEndDrag(event, id, end, actions);
    return;
  }
  if (edges !== undefined) {
    actions.onSelect(id);
    followResize(event, id, edges, actions);
    return;
  }

  // Pressing on one of several selected items keeps them all, so they can be dragged.
  const isInGroup = actions.isInGroup(id);
  if (id !== null && !isInGroup) {
    actions.onSelect(id);
  }

  // Nodes are dragged. Empty space, lines and stubs move the view.
  const box = actions.getBoxes().get(id);
  if (box === undefined) {
    // A click on empty space, without moving, clears the selection.
    followPan(event, actions, () => (id === null ? actions.onSelect(null) : null));
  } else {
    followNodeDrag(event, box, actions, () => (isInGroup ? actions.onSelect(id) : null));
  }
}

/** Draw a selection rectangle. A click without movement adds or removes one item. */
function followSelectionBox(start, id, actions) {
  const outline = document.createElement("div");
  outline.className = "selection-box";
  const rectangle = (event) => ({
    left: Math.min(start.clientX, event.clientX),
    top: Math.min(start.clientY, event.clientY),
    right: Math.max(start.clientX, event.clientX),
    bottom: Math.max(start.clientY, event.clientY),
  });

  const move = (event) => {
    const { left, top, right, bottom } = rectangle(event);
    Object.assign(outline.style, {
      left: `${left}px`, top: `${top}px`,
      width: `${right - left}px`, height: `${bottom - top}px`,
    });
    document.body.append(outline);
  };

  followDrag(start, {
    move,
    drop: (event) => {
      outline.remove();
      actions.onSelectInside(rectangle(event));
    },
    cancel: () => outline.remove(),
    click: () => (id === null ? null : actions.onToggle(id)),
  });
}

/** Move a node along with the mouse. */
function followNodeDrag(start, box, actions, click) {
  const positionFor = (event) => ({
    x: Math.round(box.x + (event.clientX - start.clientX) / actions.getScale()),
    y: Math.round(box.y + (event.clientY - start.clientY) / actions.getScale()),
  });

  followDrag(start, {
    move: (event) => actions.onDrag(box.id, positionFor(event), event.clientX, event.clientY),
    drop: (event) => actions.onDrop(box.id, positionFor(event), event.clientX, event.clientY),
    cancel: () => actions.onCancel(),
    click,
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
function followPan(start, actions, click) {
  let last = start;

  const pan = (event) => {
    actions.onPan(event.clientX - last.clientX, event.clientY - last.clientY);
    last = event;
  };

  followDrag(start, { move: pan, drop: pan, cancel: () => {}, click });
}

/** Follow the mouse until the button is released. Without movement it counts as a click. */
function followDrag(start, { move, drop, cancel, click = () => {} }) {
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
    } else if (event.type === "pointerup") {
      click();
    }
  };

  window.addEventListener("pointermove", handleMove, { signal: listeners.signal });
  window.addEventListener("pointerup", finish, { signal: listeners.signal });
  window.addEventListener("pointercancel", finish, { signal: listeners.signal });
}
