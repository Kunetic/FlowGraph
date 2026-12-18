// Turns mouse actions on the drawing into selecting, dragging, resizing, panning,
// zooming and opening.
// The left button selects and drags, and a click on a node's title renames it.
// A click on a link in a title opens the link instead.
// The right button pans, or opens a menu on a click.
// Shift or Ctrl (Cmd on a Mac) adds to the selection.

const DRAG_THRESHOLD = 4;
const ZOOM_SPEED = 0.0015;
const PIXELS_PER_LINE = 33;
const RIGHT_BUTTON = 2;
const IS_MAC = navigator.platform.startsWith("Mac");

/**
 * Listen to the mouse on the drawing.
 *
 * @param {SVGSVGElement} svg The drawing.
 * @param {object} actions What to do:
 *     getBoxes() gives the boxes on screen, getScale() the zoom level,
 *     onPress() is called first, onSelect(id) takes null for empty space,
 *     isInGroup(id) is true for one of several selected items,
 *     onToggle(id) and onSelectInside(rectangle, isAdding) change the selection,
 *     onDrag(id, position, x, y) shows a move, onDrop(id, position, x, y) keeps it,
 *     onEndDrag(id, end, x, y) and onEndDrop(id, end, x, y) do the same for a line end,
 *     onControlDrag(id, index, x, y) and onControlDrop(id, index, x, y) for a control point,
 *     which onSelectControl(id, index) selects on a click,
 *     onResize(id, edges, dx, dy) and onResizeDrop(id, edges, dx, dy) for a node's size,
 *     onCancel() drops it, onClickLabel(id) renames a node,
 *     onDoubleClick(id, isOnLabel, x, y) renames, opens or adds a control point to a line,
 *     onJump(stubId) goes to an outside node,
 *     onSelectIcon(id, index) selects a decoration, onIconDrag(id, index, x, y) shows it
 *     being carried to another node, and onIconDrop(id, index, x, y) puts it there,
 *     onOpen(id) looks inside a node, onPan(dx, dy) moves the view,
 *     onContextMenu(id, x, y) shows the right click menu,
 *     and onZoom(clientX, clientY, factor) zooms.
 */
export function watchPointer(svg, actions) {
  svg.addEventListener("pointerdown", (event) => handlePress(event, actions));

  svg.addEventListener("dblclick", (event) => {
    // Icons, links and the dots on lines act on a single click.
    const isOnButton = event.target.closest("[data-icon], a[href], .handle") !== null;
    if (isAddingToSelection(event) || isOnButton) {
      return;
    }
    const stubId = event.target.closest("[data-stub]")?.getAttribute("data-stub");
    if (stubId !== undefined) {
      actions.onJump(stubId);
      return;
    }
    const isOnLabel = event.target.closest("[data-label]") !== null;
    actions.onDoubleClick(findId(event), isOnLabel, event.clientX, event.clientY);
  });

  // Our own menu replaces the browser's. It opens when the button is released.
  svg.addEventListener("contextmenu", (event) => event.preventDefault());

  // Not passive, so the page itself does not scroll or zoom.
  svg.addEventListener("wheel", (event) => {
    event.preventDefault();
    const pixels = event.deltaMode === 1 ? event.deltaY * PIXELS_PER_LINE : event.deltaY;
    actions.onZoom(event.clientX, event.clientY, Math.exp(-pixels * ZOOM_SPEED));
  }, { passive: false });
}

/** Find which node, stub or connector the mouse is on. */
function findId(event) {
  const item = event.target.closest("[data-id], [data-stub]");

  return item?.getAttribute("data-id") ?? item?.getAttribute("data-stub") ?? null;
}

/** Find which of a node's attachments has its icon under the mouse, if any. */
function findIconIndex(event) {
  const index = event.target.closest("[data-index]")?.getAttribute("data-index");
  if (index === undefined || index === "graph") {
    return index;
  }

  return Number(index);
}

/** Check for the keys that mean "add to what is selected". */
function isAddingToSelection(event) {
  return event.shiftKey || (IS_MAC ? event.metaKey : event.ctrlKey);
}

/** Decide what pressing a mouse button starts. */
function handlePress(event, actions) {
  // On a Mac, Ctrl with a click is a right click.
  const isRight = event.button === RIGHT_BUTTON || (IS_MAC && event.ctrlKey);
  if (event.button !== 0 && !isRight) {
    return;
  }
  // A link in a node label opens with a plain click, so the browser handles that press.
  const isOnLink = event.target.closest("a[href]") !== null;
  if (isOnLink && !isRight && !isAddingToSelection(event)) {
    return;
  }
  // Stops the browser from selecting page text while dragging.
  event.preventDefault();
  actions.onPress();
  const id = findId(event);

  if (isRight) {
    const index = findIconIndex(event);
    const openMenu = () => actions.onContextMenu(id, event.clientX, event.clientY, index);
    followPan(event, actions, openMenu);
  } else if (isAddingToSelection(event)) {
    followSelectionBox(event, actions, {
      isAdding: true,
      click: () => (id === null ? null : actions.onToggle(id)),
    });
  } else if (event.target.closest("[data-open]") !== null) {
    // The open button works on a single click and does not select or drag.
    actions.onOpen(id);
  } else {
    startDrag(event, id, actions);
  }
}

/** Start dragging whatever is under the mouse. */
function startDrag(event, id, actions) {
  const via = event.target.closest("[data-via]")?.getAttribute("data-via");
  if (via !== undefined) {
    followControlDrag(event, id, Number(via), actions);
    return;
  }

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

  // A click on an icon selects just the icon. Dragging it carries it to another node.
  const index = findIconIndex(event);
  if (index !== undefined) {
    followIconDrag(event, id, index, actions);
    return;
  }

  startItemDrag(event, id, actions);
}

/** Drag a node, or draw a selection rectangle from anything else. */
function startItemDrag(event, id, actions) {
  // Pressing on one of several selected items keeps them all, so they can be dragged.
  const isInGroup = actions.isInGroup(id);
  if (id !== null && !isInGroup) {
    actions.onSelect(id);
  }

  // Nodes are dragged. From empty space and lines you draw a selection rectangle.
  const box = actions.getBoxes().get(id);
  const click = () => (isInGroup || id === null ? actions.onSelect(id) : null);
  if (box === undefined) {
    followSelectionBox(event, actions, { isAdding: false, click });
    return;
  }

  // A click on the title renames the node. Dragging by the title still moves it.
  const isOnLabel = event.target.closest("[data-label]") !== null;
  followNodeDrag(event, box, actions, isOnLabel ? () => actions.onClickLabel(id) : click);
}

/** Draw a selection rectangle. A click without movement does what click() says. */
function followSelectionBox(start, actions, { isAdding, click }) {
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
      actions.onSelectInside(rectangle(event), isAdding);
    },
    cancel: () => outline.remove(),
    click,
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

/** Carry a decoration's icon along with the mouse. Without movement it is selected. */
function followIconDrag(start, id, index, actions) {
  followDrag(start, {
    move: (event) => actions.onIconDrag(id, index, event.clientX, event.clientY),
    drop: (event) => actions.onIconDrop(id, index, event.clientX, event.clientY),
    cancel: () => actions.onCancel(),
    click: () => actions.onSelectIcon(id, index),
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

/** Move a control point of a line along with the mouse. Without movement it is selected. */
function followControlDrag(start, id, index, actions) {
  followDrag(start, {
    move: (event) => actions.onControlDrag(id, index, event.clientX, event.clientY),
    drop: (event) => actions.onControlDrop(id, index, event.clientX, event.clientY),
    cancel: () => actions.onCancel(),
    click: () => actions.onSelectControl(id, index),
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
