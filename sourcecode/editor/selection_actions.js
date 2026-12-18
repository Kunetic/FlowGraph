// What the right click menu offers for the selected items.

import { layoutNodes } from "./auto_layout.js";
import { showContextMenu } from "./context_menu.js";
import { removeAttachment } from "./decorations.js";
import { arrangeLevel, findItem, setLabel } from "./graph_edits.js";
import { measureLabel } from "./label_measure.js";
import { groupNodes, unpackNode } from "./nesting_edits.js";
import { placeNodes } from "./node_placement.js";
import { buildView } from "./view_builder.js";

const GROUP_LABEL = "Label";

export class SelectionActions {
  #store;
  #canvas;
  #actions;
  #arrows;
  #clipboard;

  /**
   * @param {import("./graph_store.js").GraphStore} store
   * @param {import("./canvas_view.js").CanvasView} canvas
   * @param {import("./canvas_actions.js").CanvasActions} actions
   * @param {import("./arrow_panel.js").ArrowPanel} arrows
   * @param {import("./clipboard_actions.js").ClipboardActions} clipboard
   */
  constructor(store, canvas, actions, arrows, clipboard) {
    this.#store = store;
    this.#canvas = canvas;
    this.#actions = actions;
    this.#arrows = arrows;
    this.#clipboard = clipboard;
  }

  /** Show the menu for what was right clicked. An icon has a menu of its own. */
  showMenu(id, x, y, iconIndex) {
    this.#actions.commitTyping();
    if (iconIndex !== undefined) {
      this.#actions.selectIcon(id, iconIndex);
      const items = iconIndex === "graph"
        ? this.#listGraphItems(id)
        : [this.#makeRemoveItem(id, iconIndex)];
      showContextMenu(x, y, () => items);
      return;
    }

    // Empty space has a menu for the whole level.
    if (id === null) {
      this.#actions.select(null);
      showContextMenu(x, y, () => [
        { label: "Paste link", run: () => this.#clipboard.pasteLinks(x, y) },
        { label: "Arrange nodes", run: () => this.#arrange() },
        this.#makeSummaryItem(),
      ]);
      return;
    }

    // Right clicking something outside the selection selects just that.
    if (!this.#canvas.selectedIds.has(id)) {
      this.#actions.select(id);
    }
    // Without anything to offer, there is no menu.
    if (this.#listItems().length > 0) {
      showContextMenu(x, y, () => this.#listItems());
    }
  }

  /** The choices that make sense for the selection. */
  #listItems() {
    const selected = [...this.#canvas.selectedIds];
    const nodeIds = this.#canvas.view.nodes.map((node) => node.id)
      .filter((id) => selected.includes(id));
    const items = [];

    if (this.#store.graph.connectors.some((line) => selected.includes(line.id))) {
      items.push({ label: "Arrow settings", run: () => this.#arrows.open() });
    }
    if (nodeIds.length > 0) {
      items.push({ label: "Group into new node", run: () => this.#group(nodeIds) });
    }
    // An outside node can be deleted too, which only removes its link.
    const canDelete = (id) => findItem(this.#store.graph, id) !== undefined
      || this.#canvas.boxes.get(id)?.side !== undefined;
    if (selected.some(canDelete)) {
      items.push({ label: "Delete", run: () => this.#actions.deleteSelected() });
    }

    return items;
  }

  /** A checkbox for the lines from inside closed boxes. */
  #makeSummaryItem() {
    const isShown = this.#canvas.showSummaries;
    const run = () => this.#canvas.setShowSummaries(this.#store.graph, !isShown);

    return { label: "Show low level connections", checked: isShown, run };
  }

  /** Lay out this level's nodes afresh, and put all of it on screen. */
  #arrange() {
    const { nodes, stubs, connectors, freeEnds } = this.#canvas.view;
    const boxes = [...nodes, ...stubs].map((item) => this.#canvas.boxes.get(item.id));
    const places = layoutNodes(boxes, connectors);
    const positions = {
      nodes: new Map(nodes.map((node) => [node.id, places.get(node.id)])),
      outside: new Map(stubs.map((stub) => [stub.nodeId, places.get(stub.id)])),
    };
    const freeLineIds = freeEnds.map((end) => end.connectorId);

    this.#store.apply(
      arrangeLevel(this.#store.graph, this.#canvas.viewId, positions, freeLineIds),
    );
    this.#canvas.fit();
  }

  /** The choices for a node's nested graph. */
  #listGraphItems(nodeId) {
    return [
      { label: "Unpack", run: () => this.#unpack(nodeId) },
      { label: "Delete sub-graph", run: () => this.#actions.deleteContents(nodeId) },
    ];
  }

  /** The choice to take a decoration off a node. */
  #makeRemoveItem(nodeId, index) {
    const { type } = findItem(this.#store.graph, nodeId).attachments[index];
    const run = () => this.#store.apply(removeAttachment(this.#store.graph, nodeId, index));

    return { label: type === "text" ? "Remove text" : "Remove", run };
  }

  /** Move a node's contents up next to it, keeping how they are arranged. */
  #unpack(nodeId) {
    const graph = this.#store.graph;
    const contentBoxes = placeNodes(buildView(graph, nodeId), graph.layout ?? {}, measureLabel);
    const contentIds = graph.nodes.filter((node) => node.parent === nodeId).map((node) => node.id);

    this.#store.apply(unpackNode(graph, nodeId, {
      viewPositions: this.#canvas.findNodePositions(),
      nodeBox: this.#canvas.boxes.get(nodeId),
      contentPositions: new Map(contentIds.map((id) => [id, contentBoxes.get(id)])),
    }));

    // Select what came out, ready to be moved.
    this.#canvas.select(contentIds);
  }

  /** Put nodes into a new nested node and ask for its name. */
  #group(nodeIds) {
    const where = { viewId: this.#canvas.viewId, viewPositions: this.#canvas.findNodePositions() };
    const grouped = groupNodes(this.#store.graph, nodeIds, where);
    this.#store.apply(setLabel(grouped.graph, grouped.id, GROUP_LABEL));

    this.#actions.startNaming(findItem(this.#store.graph, grouped.id).id);
  }
}
