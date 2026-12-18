// A text field that appears on top of a label, so you can change it in place.
// Enter or clicking elsewhere keeps the text. Escape throws it away.
// A node label may have several lines: Shift+Enter or Alt+Enter starts a new one.

import { LABEL_LIMIT, NODE_LABEL_LIMIT } from "./labels.js";

const MINIMUM_WIDTH = 120;
const MAXIMUM_WIDTH = 340;
const LETTER_WIDTH = 8;

export class LabelEditor {
  #input;
  #onConfirm;
  #itemId = null;
  #originalText = "";
  #allowsLines = false;

  /**
   * @param {HTMLTextAreaElement} input The text field to use.
   * @param {(id: string, label: string) => void} onConfirm Called when a label was changed.
   */
  constructor(input, onConfirm) {
    this.#input = input;
    this.#onConfirm = onConfirm;

    input.addEventListener("keydown", (event) => this.#handleKey(event));
    input.addEventListener("input", () => this.#fitSize());
    input.addEventListener("dblclick", () => input.select());
    input.addEventListener("blur", () => this.commit());
  }

  /**
   * Start editing, with the typing cursor at the end or all text selected.
   *
   * @param {string} itemId The node or connector being renamed.
   * @param {string} text Its current label.
   * @param {{x: number, y: number}} center Where the label is on the page, in pixels.
   * @param {{selectAll?: boolean, isNode?: boolean}} [options] selectAll selects the text,
   *     so typing replaces it. A node label may be longer and have several lines.
   */
  open(itemId, text, center, { selectAll = false, isNode = false } = {}) {
    this.#itemId = itemId;
    this.#originalText = text;
    this.#allowsLines = isNode;

    this.#input.value = text;
    this.#input.maxLength = isNode ? NODE_LABEL_LIMIT : LABEL_LIMIT;
    this.#input.style.left = `${center.x}px`;
    this.#input.style.top = `${center.y}px`;

    // The field needs to be visible to know how high its text is.
    this.#input.hidden = false;
    this.#fitSize();
    this.#input.focus();
    this.#input.setSelectionRange(selectAll ? 0 : text.length, text.length);
  }

  /** Keep the typed text and close the field. Does nothing if it is closed. */
  commit() {
    const itemId = this.#itemId;
    // A line label stays on one line, even if several were pasted in.
    const text = this.#allowsLines
      ? this.#input.value
      : this.#input.value.replace(/\s*\n\s*/g, " ");

    if (itemId === null) {
      return;
    }
    this.#close();
    if (text !== this.#originalText) {
      this.#onConfirm(itemId, text);
    }
  }

  /** Close the field. The ID is cleared first, as hiding the field also ends editing. */
  #close() {
    this.#itemId = null;
    this.#input.hidden = true;
  }

  /** Enter keeps the text and Escape drops it. With Shift or Alt, Enter starts a new line. */
  #handleKey(event) {
    // Some keyboards use Enter to finish composing a character.
    if (event.isComposing) {
      return;
    }

    if (event.key === "Enter" && this.#allowsLines && (event.shiftKey || event.altKey)) {
      event.preventDefault();
      this.#addLineBreak();
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.commit();
    } else if (event.key === "Escape") {
      this.#close();
    }
  }

  /** Put a line break where the typing cursor is, if the limit leaves room for it. */
  #addLineBreak() {
    const input = this.#input;
    const selected = input.selectionEnd - input.selectionStart;
    if (input.value.length - selected >= input.maxLength) {
      return;
    }

    input.setRangeText("\n", input.selectionStart, input.selectionEnd, "end");
    this.#fitSize();
  }

  /** Make the field wide enough for its longest line, and high enough for all lines. */
  #fitSize() {
    const input = this.#input;
    const longest = Math.max(...input.value.split("\n").map((line) => line.length));
    const width = Math.min(MAXIMUM_WIDTH, Math.max(MINIMUM_WIDTH, (longest + 3) * LETTER_WIDTH));
    input.style.width = `${width}px`;

    // Shrink first, so the field can also get lower when lines are removed.
    const borders = input.offsetHeight - input.clientHeight;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight + borders}px`;
  }
}
