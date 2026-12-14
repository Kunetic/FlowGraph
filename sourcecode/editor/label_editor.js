// A text field that appears on top of a label, so you can change it in place.
// Enter or clicking elsewhere keeps the text. Escape throws it away.

const MINIMUM_WIDTH = 120;
const LETTER_WIDTH = 8;

export class LabelEditor {
  #input;
  #onConfirm;
  #itemId = null;
  #originalText = "";

  /**
   * @param {HTMLInputElement} input The text field to use.
   * @param {(id: string, label: string) => void} onConfirm Called when a label was changed.
   */
  constructor(input, onConfirm) {
    this.#input = input;
    this.#onConfirm = onConfirm;

    input.addEventListener("keydown", (event) => this.#handleKey(event));
    input.addEventListener("input", () => this.#fitWidth());
    input.addEventListener("dblclick", () => input.select());
    input.addEventListener("blur", () => this.commit());
  }

  /**
   * Start editing, with the typing cursor at the end or all text selected.
   *
   * @param {string} itemId The node or connector being renamed.
   * @param {string} text Its current label.
   * @param {{x: number, y: number}} center Where the label is on the page, in pixels.
   * @param {boolean} [selectAll] True to select the text, so typing replaces it.
   */
  open(itemId, text, center, selectAll = false) {
    this.#itemId = itemId;
    this.#originalText = text;

    this.#input.value = text;
    this.#input.style.left = `${center.x}px`;
    this.#input.style.top = `${center.y}px`;
    this.#fitWidth();

    this.#input.hidden = false;
    this.#input.focus();
    this.#input.setSelectionRange(selectAll ? 0 : text.length, text.length);
  }

  /** Keep the typed text and close the field. Does nothing if it is closed. */
  commit() {
    const itemId = this.#itemId;
    const text = this.#input.value;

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

  /** Enter keeps the text and Escape drops it. */
  #handleKey(event) {
    // Some keyboards use Enter to finish composing a character.
    if (event.isComposing) {
      return;
    }

    if (event.key === "Enter") {
      this.commit();
    } else if (event.key === "Escape") {
      this.#close();
    }
  }

  /** Make the field wide enough for its text. */
  #fitWidth() {
    const width = Math.max(MINIMUM_WIDTH, (this.#input.value.length + 3) * LETTER_WIDTH);
    this.#input.style.width = `${width}px`;
  }
}
