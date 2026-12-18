// The floating panel for one text box. It shows formatted text.
// Click the text to edit its Markdown, and click elsewhere to see it formatted again.

import { setText } from "./decorations.js";
import { makeMovable, makeResizable } from "./floating_panel.js";
import { findItem } from "./graph_edits.js";
import { nameShortly } from "./labels.js";
import { showMarkdown } from "./markdown_view.js";
import { watchTextKeys } from "./text_keys.js";

const PLACE_KEY = "flowgraph.details-place";
const SIZE_KEY = "flowgraph.details-size";

export class DetailPanel {
  #panel;
  #store;
  #name;
  #view;
  #editor;
  #onDismiss;
  #movable = null;
  // The node and the place in its list of the text box being shown.
  #shown = null;

  /**
   * @param {HTMLElement} panel The panel, with its parts marked by data-part.
   * @param {import("./graph_store.js").GraphStore} store
   * @param {() => void} onDismiss Called when the close button is pressed.
   */
  constructor(panel, store, onDismiss) {
    this.#panel = panel;
    this.#store = store;
    this.#onDismiss = onDismiss;
    this.#name = panel.querySelector('[data-part="name"]');
    this.#view = panel.querySelector('[data-part="view"]');
    this.#editor = panel.querySelector('[data-part="editor"]');
    this.#watch();
  }

  /**
   * Open the panel for a text box.
   *
   * @param {string} nodeId The node.
   * @param {number} index The text box's place in the node's list.
   */
  show(nodeId, index) {
    this.commit();
    this.#shown = { nodeId, index };
    this.#panel.hidden = false;

    // Making it movable needs a visible panel, so it waits until now.
    const start = { x: window.innerWidth - 500, y: 60 };
    makeResizable(this.#panel, SIZE_KEY);
    this.#movable ??= makeMovable(this.#panel, PLACE_KEY, start);
    this.#movable.place();

    this.#setEditing(false);
    this.refresh();
  }

  /** Put the typing cursor in the text. */
  edit() {
    this.#setEditing(true);
    this.#editor.focus();
  }

  /** Keep what was typed and put the panel away. */
  close() {
    this.commit();
    // Nothing is shown first, so hiding the editor writes nothing.
    this.#shown = null;
    this.#panel.hidden = true;
    this.#setEditing(false);
  }

  /** Keep what has been typed. */
  commit() {
    if (this.#shown !== null && !this.#editor.hidden) {
      const { nodeId, index } = this.#shown;
      this.#store.apply(setText(this.#store.graph, nodeId, index, this.#editor.value));
    }
  }

  /** Fill the panel from the graph again, after the graph has changed. */
  refresh() {
    if (this.#shown === null) {
      return;
    }
    const node = findItem(this.#store.graph, this.#shown.nodeId);
    const box = node?.attachments?.[this.#shown.index];

    // Only text boxes can be shown. Other kinds are selected without a panel.
    this.#panel.hidden = box?.type !== "text";
    if (this.#panel.hidden) {
      return;
    }

    this.#name.textContent = nameShortly(node.label ?? "") || "(unnamed)";
    this.#showText(box.text ?? "");
  }

  /** Put the text in both the formatted view and the editor. */
  #showText(text) {
    // Setting the value moves the cursor, so only do it when the text differs.
    if (this.#editor.value !== text) {
      this.#editor.value = text;
    }
    showMarkdown(this.#view, text);
    if (text === "") {
      this.#view.textContent = "Click to write";
    }
    this.#view.classList.toggle("empty", text === "");
  }

  /** Listen for typing, clicking and closing. */
  #watch() {
    this.#view.addEventListener("click", (event) => {
      // Links open, and selecting text to copy it is not a wish to edit.
      const isSelecting = String(window.getSelection()) !== "";
      if (event.target.closest("a") === null && !isSelecting) {
        this.edit();
      }
    });
    this.#editor.addEventListener("blur", () => {
      this.commit();
      this.#setEditing(false);
    });
    this.#panel.querySelector('[data-part="close"]')
      .addEventListener("click", () => this.#onDismiss());
    watchTextKeys(this.#editor);

    // Pressing the title or outside the panel ends editing. Dragging the panel and the drawing
    // would not take the cursor away themselves.
    window.addEventListener("pointerdown", (event) => {
      const isAway = !this.#panel.contains(event.target) || event.target.closest(".title") !== null;
      if (isAway && document.activeElement === this.#editor) {
        this.#editor.blur();
      }
    }, { capture: true });
    window.addEventListener("beforeunload", () => this.commit());
  }

  /** Show either the editor or the formatted view. */
  #setEditing(isEditing) {
    this.#editor.hidden = !isEditing;
    this.#view.hidden = isEditing;
  }
}
