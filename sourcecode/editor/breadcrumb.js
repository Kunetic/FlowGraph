// Shows where you are, such as "Top > Python server", with links back.

/**
 * Fill an element with the path to the open node. It is hidden at the top level.
 *
 * @param {HTMLElement} nav The element to fill.
 * @param {{id: string, label: string}[]} path The open nodes, outermost first.
 */
export function drawPath(nav, path) {
  const steps = [{ id: null, label: "Top" }, ...path];

  // Every step is a link, except the one you are looking at.
  const items = steps.map((step, index) => {
    if (index === steps.length - 1) {
      // Wrapped, so it can be spaced like the links.
      const here = document.createElement("span");
      here.textContent = step.label;
      return here;
    }
    const link = document.createElement("a");
    link.textContent = step.label;
    // A node dragged onto this link moves to that level.
    link.dataset.dropLevel = step.id ?? "";
    link.href = step.id === null ? "#" : buildOpenAddress(step.id);
    return link;
  });

  nav.replaceChildren(...items.flatMap((item) => [" > ", item]).slice(1));
  nav.hidden = path.length === 0;
}

/**
 * Find which step of the path is at a position in the window.
 *
 * @param {number} x
 * @param {number} y
 * @returns {?string|undefined} The node ID, null for the top, or undefined if not on a link.
 */
export function findDropLevel(x, y) {
  const link = document.elementFromPoint(x, y)?.closest("[data-drop-level]");
  if (!link) {
    return undefined;
  }

  return link.dataset.dropLevel || null;
}

/**
 * Highlight the step a dragged node would move to.
 *
 * @param {?string|undefined} level As given by findDropLevel().
 */
export function markDropLevel(level) {
  for (const link of document.querySelectorAll("[data-drop-level]")) {
    link.classList.toggle("drop-target", (link.dataset.dropLevel || null) === level);
  }
}

/**
 * Make the address ending that opens a node.
 *
 * @param {string} nodeId The node to look inside.
 * @returns {string} Text to use after the page address.
 */
export function buildOpenAddress(nodeId) {
  return `#${new URLSearchParams({ open: nodeId })}`;
}
