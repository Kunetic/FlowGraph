// The controls above the drawing: the Save button and messages.

export class Toolbar {
  #elements;

  /**
   * @param {{save: HTMLButtonElement, status: HTMLElement}} elements The parts to use.
   * @param {() => void} onSave Called when the Save button is clicked.
   */
  constructor(elements, onSave) {
    this.#elements = elements;
    elements.save.addEventListener("click", onSave);
  }

  /** Show on the button and the browser tab whether there is something to save. */
  setUnsaved(hasUnsavedChanges) {
    this.#elements.save.disabled = !hasUnsavedChanges;
    this.#elements.save.textContent = hasUnsavedChanges ? "Save" : "Saved";
    document.title = hasUnsavedChanges ? "● FlowGraph" : "FlowGraph";
  }

  /** Show a message, such as why saving failed. */
  setStatus(message) {
    this.#elements.status.textContent = message;
  }
}
