// The menu that appears where you click with the right mouse button.

let openMenu = null;

/**
 * Show a menu at a position in the window. It closes when you pick something or click elsewhere.
 *
 * @param {number} x
 * @param {number} y
 * @param {object[]} items From top to bottom. Each is one of:
 *     {label, run, checked?}, a choice, shown as a checkbox if it has "checked",
 *     {heading}, a title for what follows,
 *     or {choices: [{label, name, checked, run}]}, a row where one button is marked.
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
function createItem({ label, run, checked, heading, choices }) {
  const item = document.createElement("li");
  if (heading !== undefined) {
    item.className = "heading";
    item.textContent = heading;
  } else if (choices !== undefined) {
    item.className = "choices";
    item.append(...choices.map((choice) => createButton(choice, "menuitemradio")));
  } else {
    item.append(createButton({ label, run, checked }, "menuitemcheckbox"));
  }

  return item;
}

/** Make a button that closes the menu and does its job. */
function createButton({ label, name, run, checked }, role) {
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
    openMenu.close();
    run();
  });

  return button;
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
