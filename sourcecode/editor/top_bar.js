// The bar across the top: which file is open, whether it is saved, and messages.

export class TopBar {
  #elements;
  #name = "";
  #hasUnsavedChanges = false;

  /** @param {{fileName: HTMLElement, status: HTMLElement}} elements The parts to use. */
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
    this.#showName();
  }

  /** Mark the file name and the browser tab when there is something to save. */
  setUnsaved(hasUnsavedChanges) {
    this.#hasUnsavedChanges = hasUnsavedChanges;
    this.#showName();
  }

  /** Show a message, such as why saving failed. */
  setStatus(message) {
    this.#elements.status.textContent = message;
  }

  /** A dot in front of the name means there are unsaved changes. */
  #showName() {
    const title = `${this.#hasUnsavedChanges ? "● " : ""}${this.#name}`;

    this.#elements.fileName.textContent = title;
    document.title = `${title} - FlowGraph`;
  }
}
