// Things that are attached to a node. A node keeps them in its "attachments" list.
// A text box is the only kind so far. Other kinds are left as they are.
// An attachment is named by its place in the list.
// Each change returns a new graph and leaves the old one alone.

const TEXT = "text";

/**
 * Attach an empty text box to a node.
 *
 * @param {object} graph The graph before the change.
 * @param {string} nodeId The node.
 * @returns {object} The changed graph.
 */
export function addTextBox(graph, nodeId) {
  return changeNode(graph, nodeId, (list) => [...list, { type: TEXT }]);
}

/**
 * Change what a text box says. An empty text is not stored.
 *
 * @param {object} graph The graph before the change.
 * @param {string} nodeId The node.
 * @param {number} index The text box's place in the node's list.
 * @param {string} text The new text.
 * @returns {object} The changed graph, or the same one if nothing changed.
 */
export function setText(graph, nodeId, index, text) {
  const stored = text.trim() === "" ? "" : text;

  return changeNode(graph, nodeId, (list) => {
    const box = list[index];
    if (box?.type !== TEXT || (box.text ?? "") === stored) {
      return null;
    }
    const changed = stored === "" ? { type: TEXT } : { type: TEXT, text: stored };
    return list.with(index, changed);
  });
}

/**
 * Take an attachment off a node.
 *
 * @param {object} graph The graph before the change.
 * @param {string} nodeId The node.
 * @param {number} index Its place in the node's list.
 * @returns {object} The changed graph, or the same one if there is nothing there.
 */
export function removeAttachment(graph, nodeId, index) {
  return changeNode(graph, nodeId, (list) => (list[index] === undefined
    ? null
    : list.toSpliced(index, 1)));
}

/** Give one node a new attachment list. change() returns null to leave the graph alone. */
function changeNode(graph, nodeId, change) {
  const node = graph.nodes.find((item) => item.id === nodeId);
  const list = node === undefined ? null : change(node.attachments ?? []);
  if (list === null) {
    return graph;
  }

  const { attachments, ...rest } = node;
  const changed = list.length > 0 ? { ...rest, attachments: list } : rest;

  return { ...graph, nodes: graph.nodes.map((item) => (item === node ? changed : item)) };
}
