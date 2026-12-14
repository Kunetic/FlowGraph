// A floating panel with things you can drag onto the drawing.
// The panel itself can be moved by its title, and remembers where you put it.

const STORAGE_KEY = "flowgraph.palette-position";
const DEFAULT_POSITION = { x: 12, y: 60 };

/**
 * Make the palette movable and its items draggable.
 *
 * @param {HTMLElement} panel The palette. Items name their kind in data-kind.
 * @param {Element} canvas Where items can be dropped.
 * @param {{onStart: () => void, onMove: (x: number, y: number) => void, onEnd: () => void,
 *     onDrop: (kind: string, x: number, y: number) => void}} actions
 */
export function watchPalette(panel, canvas, actions) {
  let position = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? DEFAULT_POSITION;
  position = placePanel(panel, position);

  panel.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    const item = event.target.closest("[data-kind]");

    if (item !== null) {
      actions.onStart();
      dragItem(event, item, canvas, actions);
    } else if (event.target.closest(".title") !== null) {
      dragPanel(event, panel, position, (moved) => {
        position = moved;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(moved));
      });
    }
  });

  // A smaller window must not leave the palette out of reach.
  window.addEventListener("resize", () => placePanel(panel, position));
}

/** Put the panel at a position, kept inside the window. Gives back where it ended up. */
function placePanel(panel, { x, y }) {
  const inside = {
    x: Math.max(0, Math.min(x, window.innerWidth - panel.offsetWidth)),
    y: Math.max(0, Math.min(y, window.innerHeight - panel.offsetHeight)),
  };
  panel.style.left = `${inside.x}px`;
  panel.style.top = `${inside.y}px`;

  return inside;
}

/** Move the panel along with the mouse. */
function dragPanel(start, panel, origin, onMoved) {
  followMouse((event) => {
    onMoved(placePanel(panel, {
      x: origin.x + event.clientX - start.clientX,
      y: origin.y + event.clientY - start.clientY,
    }));
  }, () => {});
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
    onMove(event.clientX, event.clientY);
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
