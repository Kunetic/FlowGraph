// The menu that appears where you click with the right mouse button.

let openMenu = null;

/**
 * Show a menu at a position in the window. It closes when you click elsewhere, press Escape or
 * pick something.
 *
 * @param {number} x
 * @param {number} y
 * @param {() => object[]} listItems Gives the choices from top to bottom.
 *     Each is {label, run, checked?}, shown as a checkbox if it has "checked".
 */
export function showContextMenu(x, y, listItems) {
  openMenu?.close();

  const list = document.createElement("ul");
  list.id = "context-menu";
  list.className = "popup-menu";
  list.append(...listItems().map((item) => createItem(item)));
  document.body.append(list);

  // Keep the whole menu inside the window.
  list.style.left = `${Math.min(x, window.innerWidth - list.offsetWidth)}px`;
  list.style.top = `${Math.min(y, window.innerHeight - list.offsetHeight)}px`;

  openMenu = watchForClose(list);
}

/** Make one line of the menu, with a button that closes the menu and does its job. */
function createItem({ label, run, checked }) {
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

  const item = document.createElement("li");
  item.append(button);

  return item;
}

/** Close the menu on a click elsewhere, Escape, a shortcut, scrolling, resizing or leaving. */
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
  // A shortcut such as undo would leave the marks in the menu out of date.
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || event.ctrlKey || event.metaKey) {
      close();
    }
  }, options);
  for (const type of ["wheel", "resize", "hashchange"]) {
    window.addEventListener(type, close, options);
  }

  return { close };
}
