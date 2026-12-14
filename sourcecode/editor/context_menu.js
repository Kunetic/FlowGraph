// The menu that appears where you click with the right mouse button.

let openMenu = null;

/**
 * Show a menu at a position in the window. It closes when you click elsewhere, press Escape or
 * pick something, unless that choice has "keepOpen".
 *
 * @param {number} x
 * @param {number} y
 * @param {() => object[]} listItems Gives the items from top to bottom. It is asked again
 *     after a choice that keeps the menu open. Each item is one of:
 *     {label, run, checked?}, a choice, shown as a checkbox if it has "checked",
 *     {heading}, a title for what follows,
 *     or {choices: [{label, name, checked, run}]}, a row where one button is marked.
 */
export function showContextMenu(x, y, listItems) {
  openMenu?.close();

  const list = document.createElement("ul");
  list.id = "context-menu";
  list.className = "popup-menu";
  const fill = () => list.replaceChildren(...listItems().map((item) => createItem(item, fill)));
  fill();
  document.body.append(list);

  // Keep the whole menu inside the window.
  list.style.left = `${Math.min(x, window.innerWidth - list.offsetWidth)}px`;
  list.style.top = `${Math.min(y, window.innerHeight - list.offsetHeight)}px`;

  openMenu = watchForClose(list);
}

/** Make one line of the menu. */
function createItem(entry, refresh) {
  const { heading, choices } = entry;
  const item = document.createElement("li");
  if (heading !== undefined) {
    item.className = "heading";
    item.textContent = heading;
  } else if (choices !== undefined) {
    item.className = "choices";
    item.append(...choices.map((choice) => createButton(choice, "menuitemradio", refresh)));
  } else {
    item.append(createButton(entry, "menuitemcheckbox", refresh));
  }

  return item;
}

/** Make a button that does its job, then updates or closes the menu. */
function createButton({ label, name, run, checked, keepOpen }, role, refresh) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  if (checked !== undefined) {
    button.setAttribute("role", role);
    button.setAttribute("aria-checked", String(checked));
  }
  // A short label, such as an arrow, needs a full name.
  if (name !== undefined) {
    button.title = name;
    button.setAttribute("aria-label", name);
  }
  button.addEventListener("click", () => {
    if (keepOpen) {
      run();
      refresh();
    } else {
      openMenu.close();
      run();
    }
  });

  return button;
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
