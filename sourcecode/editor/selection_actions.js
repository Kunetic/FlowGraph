// What the right click menu offers for the selected items.

import { hasArrow } from "./arrows.js";
import { showContextMenu } from "./context_menu.js";
import { removeAttachment } from "./decorations.js";
import { findContents, findItem, setArrow, setLabel, setSide } from "./graph_edits.js";
import { deleteContents, groupNodes, unpackNode } from "./nesting_edits.js";
import { placeNodes } from "./node_placement.js";
import { buildView } from "./view_builder.js";

const GROUP_LABEL = "Label";
const LINE_ENDS = [["Head", "Arrow head", "to"], ["Tail", "Arrow tail", "from"]];
const SIDE_CHOICES = [
  [null, "Auto", "Automatic"], ["top", "↑", "Top side"], ["right", "→", "Right side"],
  ["bottom", "↓", "Bottom side"], ["left", "←", "Left side"],
];

export class SelectionActions {
  #store;
  #canvas;
  #actions;

  /**
   * @param {import("./graph_store.js").GraphStore} store
   * @param {import("./canvas_view.js").CanvasView} canvas
   * @param {import("./canvas_actions.js").CanvasActions} actions
   */
  constructor(store, canvas, actions) {
    this.#store = store;
    this.#canvas = canvas;
    this.#actions = actions;
  }

  /** Show the menu for what was right clicked. An icon has a menu of its own. */
  showMenu(id, x, y, iconIndex) {
    this.#actions.commitTyping();
    if (iconIndex !== undefined) {
      this.#actions.selectIcon(id, iconIndex);
      const remove = this.#makeRemoveItem(id, iconIndex);
      showContextMenu(x, y, () => [remove]);
      return;
    }

    // Right clicking something outside the selection selects just that.
    if (id === null || !this.#canvas.selectedIds.has(id)) {
      this.#actions.select(id);
    }
    if (this.#canvas.selectedIds.size > 0) {
      showContextMenu(x, y, () => this.#listItems());
    }
  }

  /** The choices that make sense for the selection. */
  #listItems() {
    const selected = [...this.#canvas.selectedIds];
    const nodeIds = this.#canvas.view.nodes.map((node) => node.id)
      .filter((id) => selected.includes(id));
    const items = this.#listArrowItems(selected);

    // Unpacking only makes sense for one nested node.
    const single = selected.length === 1 ? this.#canvas.boxes.get(selected[0]) : undefined;
    if (single?.isContainer) {
      items.push({ label: "Unpack", run: () => this.#unpack(single.id) });
      items.push({ label: "Delete sub-graph", run: () => this.#deleteContents(single.id) });
    }
    if (nodeIds.length > 0) {
      items.push({ label: "Group into new node", run: () => this.#group(nodeIds) });
    }
    items.push({ label: "Delete", run: () => this.#actions.deleteSelected() });

    return items;
  }

  /** The choice to take a decoration off a node. */
  #makeRemoveItem(nodeId, index) {
    const { type } = findItem(this.#store.graph, nodeId).attachments[index];
    const run = () => this.#store.apply(removeAttachment(this.#store.graph, nodeId, index));

    return { label: type === "text" ? "Remove text" : "Remove", run };
  }

  /** For each end of the selected lines: its arrow tip and the side it attaches to. */
  #listArrowItems(selected) {
    const lines = this.#store.graph.connectors.filter((line) => selected.includes(line.id));
    if (lines.length === 0) {
      return [];
    }
    const ids = lines.map((line) => line.id);

    return LINE_ENDS.flatMap(([heading, tipLabel, end]) => [
      { heading },
      this.#makeTipItem(lines, ids, { label: tipLabel, end }),
      { choices: this.#listSideChoices(lines, ids, end) },
    ]);
  }

  /** A checkbox for an arrow tip. It is checked when every selected line has that tip. */
  #makeTipItem(lines, ids, { label, end }) {
    const checked = lines.every((line) => hasArrow(line, end));
    const run = () => this.#store.apply(setArrow(this.#store.graph, ids, end, !checked));

    return { label, checked, run, keepOpen: true };
  }

  /** One button per side. The one that every selected line uses is marked. */
  #listSideChoices(lines, ids, end) {
    return SIDE_CHOICES.map(([side, label, name]) => ({
      label,
      name,
      checked: lines.every((line) => (line[`${end}Side`] ?? null) === side),
      keepOpen: true,
      run: () => this.#store.apply(setSide(this.#store.graph, ids, end, side)),
    }));
  }

  /** Move a node's contents up next to it, keeping how they are arranged. */
  #unpack(nodeId) {
    const graph = this.#store.graph;
    const contentBoxes = placeNodes(buildView(graph, nodeId), graph.layout ?? {});
    const contentIds = graph.nodes.filter((node) => node.parent === nodeId).map((node) => node.id);

    this.#store.apply(unpackNode(graph, nodeId, {
      viewPositions: this.#canvas.findNodePositions(),
      nodeBox: this.#canvas.boxes.get(nodeId),
      contentPositions: new Map(contentIds.map((id) => [id, contentBoxes.get(id)])),
    }));

    // Select what came out, ready to be moved.
    this.#canvas.select(contentIds);
  }

  /** Delete everything inside a node, after asking. */
  #deleteContents(nodeId) {
    const count = findContents(this.#store.graph, nodeId).length;
    const question = `Delete the ${count} node(s) inside it?`;

    if (count === 0 || window.confirm(question)) {
      this.#store.apply(deleteContents(this.#store.graph, nodeId));
    }
  }

  /** Put nodes into a new nested node and ask for its name. */
  #group(nodeIds) {
    const where = { viewId: this.#canvas.viewId, viewPositions: this.#canvas.findNodePositions() };
    const grouped = groupNodes(this.#store.graph, nodeIds, where);
    this.#store.apply(setLabel(grouped.graph, grouped.id, GROUP_LABEL));

    this.#actions.startNaming(findItem(this.#store.graph, grouped.id).id);
  }
}
