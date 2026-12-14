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
      return step.label;
    }
    const link = document.createElement("a");
    link.textContent = step.label;
    link.href = step.id === null ? "#" : buildOpenAddress(step.id);
    return link;
  });

  nav.replaceChildren(...items.flatMap((item) => [" > ", item]).slice(1));
  nav.hidden = path.length === 0;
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
