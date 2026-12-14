// The menu that appears where you click with the right mouse button.

let openMenu = null;

/**
 * Show a menu at a position in the window. It closes when you pick something or click elsewhere.
 *
 * @param {number} x
 * @param {number} y
 * @param {{label: string, run: () => void, checked?: boolean}[]} items The choices, from top
 *     to bottom. Items with "checked" are shown as checkboxes.
 */
export function showContextMenu(x, y, items) {
  openMenu?.close();

  const list = document.createElement("ul");
  list.id = "context-menu";
  list.className = "popup-menu";
  list.append(...items.map(createItem));
  document.body.append(list);

  // Keep the whole menu inside the window.
  list.style.left = `${Math.min(x, window.innerWidth - list.offsetWidth)}px`;
  list.style.top = `${Math.min(y, window.innerHeight - list.offsetHeight)}px`;

  openMenu = watchForClose(list);
}

/** Make one line of the menu. */
function createItem({ label, run, checked }) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  if (checked !== undefined) {
    button.setAttribute("role", "menuitemcheckbox");
    button.setAttribute("aria-checked", String(checked));
  }
  button.addEventListener("click", () => {
    openMenu.close();
    run();
  });
  item.append(button);

  return item;
}

/** Close the menu on a click elsewhere, Escape, scrolling, resizing or changing level. */
function watchForClose(list) {
  const listeners = new AbortController();
  const close = () => {
    listeners.abort();
    list.remove();
  };
  const options = { signal: listeners.signal, capture: true };

  window.addEventListener("pointerdown", (event) => {
    if (!list.contains(event.target)) {
      close();
    }
  }, options);
  window.addEventListener("keydown", (event) => (event.key === "Escape" ? close() : null), options);
  for (const type of ["wheel", "resize", "hashchange"]) {
    window.addEventListener(type, close, options);
  }

  return { close };
}
