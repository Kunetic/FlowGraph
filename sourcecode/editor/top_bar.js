// The bar across the top: which file is open, whether it is saved, and messages.

export class TopBar {
  #elements;
  #name = "";

  /** @param {{fileName: HTMLElement, unsavedDot: HTMLElement, status: HTMLElement}} elements
   *     The parts to use. */
  constructor(elements) {
    this.#elements = elements;
  }

  /** The name of the open file. */
  get fileName() {
    return this.#name;
  }

  /** Show which file is open. */
  setFileName(name) {
    this.#name = name;
    this.#elements.fileName.textContent = name;
  }

  /** Show a dot after the file name when there is something to save. */
  setUnsaved(hasUnsavedChanges) {
    this.#elements.unsavedDot.hidden = !hasUnsavedChanges;
  }

  /** Show a message, such as why saving failed. */
  setStatus(message) {
    this.#elements.status.textContent = message;
  }
}
