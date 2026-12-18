// The floating panel for the selected lines: which ends have an arrow tip,
// and which side of a node each end attaches to.
// It opens from the right click menu, and closes with its close button or a click outside it.
// Clicking another line keeps it open for that line.

import { hasArrow } from "./arrows.js";
import { makeMovable } from "./floating_panel.js";
import { setArrow, setSide } from "./graph_edits.js";

const PLACE_KEY = "flowgraph.arrows-place";
const DEFAULT_POSITION = { x: 12, y: 250 };

export class ArrowPanel {
  #panel;
  #store;
  #getSelectedIds;
  #movable = null;
  #isOpen = false;
  #outsideListener = null;

  /**
   * @param {HTMLElement} panel The panel. Its buttons name their line end in data-end.
   *     Side buttons also name their side in data-side, which is empty for automatic.
   *     The close button is marked with data-part="close".
   * @param {import("./graph_store.js").GraphStore} store
   * @param {() => Set<string>} getSelectedIds Gives what is selected now.
   */
  constructor(panel, store, getSelectedIds) {
    this.#panel = panel;
    this.#store = store;
    this.#getSelectedIds = getSelectedIds;
    panel.addEventListener("click", (event) => this.#handleClick(event));
    panel.querySelector('[data-part="close"]').addEventListener("click", () => this.close());
  }

  /** Show the panel for the selected lines. */
  open() {
    this.#isOpen = true;
    this.refresh();
    if (!this.#isOpen) {
      return;
    }

    // A press anywhere else, such as on the drawing, puts it away.
    // A press on a line or a line end keeps it open, to show that line instead.
    this.#outsideListener?.abort();
    this.#outsideListener = new AbortController();
    window.addEventListener("pointerdown", (event) => {
      const isOnLine = (event.target.closest?.(".connector[data-id], .handle") ?? null) !== null;
      if (!this.#panel.contains(event.target) && !isOnLine) {
        this.close();
      }
    }, { signal: this.#outsideListener.signal, capture: true });
  }

  /** Put the panel away. */
  close() {
    this.#isOpen = false;
    this.#outsideListener?.abort();
    this.#outsideListener = null;
    this.#panel.hidden = true;
  }

  /** Update the marks to match the selected lines. With no lines left, the panel closes. */
  refresh() {
    if (!this.#isOpen) {
      return;
    }
    const lines = this.#findSelectedLines();
    if (lines.length === 0) {
      this.close();
      return;
    }
    const wasHidden = this.#panel.hidden;
    this.#panel.hidden = false;

    // Making it movable needs a visible panel, so it waits until now.
    if (wasHidden) {
      this.#movable ??= makeMovable(this.#panel, PLACE_KEY, DEFAULT_POSITION);
      this.#movable.place();
    }

    // A mark means every selected line has that tip or side.
    for (const button of this.#panel.querySelectorAll("[data-end]")) {
      const { end, side } = button.dataset;
      const isChecked = side === undefined
        ? lines.every((line) => hasArrow(line, end))
        : lines.every((line) => (line[`${end}Side`] ?? "") === side);
      button.setAttribute("aria-checked", String(isChecked));
    }
  }

  /** Turn a tip on or off, or choose a side, for all selected lines. */
  #handleClick(event) {
    const button = event.target.closest("[data-end]");
    if (button === null) {
      return;
    }
    const ids = this.#findSelectedLines().map((line) => line.id);
    const { end, side } = button.dataset;
    const graph = this.#store.graph;

    if (side === undefined) {
      const isOn = button.getAttribute("aria-checked") !== "true";
      this.#store.apply(setArrow(graph, ids, end, isOn));
    } else {
      this.#store.apply(setSide(graph, ids, end, side === "" ? null : side));
    }
  }

  /** The lines that are selected. */
  #findSelectedLines() {
    const selected = this.#getSelectedIds();

    return this.#store.graph.connectors.filter((line) => selected.has(line.id));
  }
}
