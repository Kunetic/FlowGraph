// A panel that floats above the drawing. It is moved by its title and remembers its place.

/**
 * Make a panel movable.
 *
 * @param {HTMLElement} panel The panel. Its title has the class "title".
 * @param {string} storageKey Where the browser remembers the position.
 * @param {{x: number, y: number}} defaultPosition Used until the panel has been moved.
 * @returns {{place: () => void}} Call place() after showing a panel that was hidden.
 */
export function makeMovable(panel, storageKey, defaultPosition) {
  let position = JSON.parse(localStorage.getItem(storageKey)) ?? defaultPosition;

  // A smaller window must not leave the panel out of reach.
  const place = () => placePanel(panel, position);

  panel.addEventListener("pointerdown", (event) => {
    const isOnTitle = event.target.closest(".title") !== null;
    if (event.button !== 0 || !isOnTitle || event.target.closest("button") !== null) {
      return;
    }
    event.preventDefault();
    followPanel(event, panel, (moved) => {
      position = moved;
      localStorage.setItem(storageKey, JSON.stringify(moved));
    });
  });

  window.addEventListener("resize", place);
  place();

  return { place };
}

/**
 * Keep the size a panel is dragged to. The dragging itself is done by the style sheet.
 *
 * @param {HTMLElement} panel The panel.
 * @param {string} storageKey Where the browser remembers the size.
 */
export function makeResizable(panel, storageKey) {
  if (panel.dataset.isResizable) {
    return;
  }
  panel.dataset.isResizable = "yes";
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved !== null) {
    panel.style.width = `${saved.width}px`;
    panel.style.height = `${saved.height}px`;
  }

  // A hidden panel has no size, which is not worth remembering.
  new ResizeObserver(() => {
    const { offsetWidth: width, offsetHeight: height } = panel;
    if (width > 0) {
      localStorage.setItem(storageKey, JSON.stringify({ width, height }));
    }
  }).observe(panel);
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

/** Move the panel along with the mouse until the button is released. */
function followPanel(start, panel, onMoved) {
  const area = panel.getBoundingClientRect();
  const listeners = new AbortController();
  const move = (event) => {
    onMoved(placePanel(panel, {
      x: area.x + event.clientX - start.clientX,
      y: area.y + event.clientY - start.clientY,
    }));
  };
  const finish = () => listeners.abort();

  window.addEventListener("pointermove", move, { signal: listeners.signal });
  window.addEventListener("pointerup", finish, { signal: listeners.signal });
  window.addEventListener("pointercancel", finish, { signal: listeners.signal });
}
