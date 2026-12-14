// The controls around the drawing: the Save button, messages, and the label field.

export class SidePanel {
  #elements;
  #onLabel;
  #shownId = null;
  #shownLabel = "";

  /**
   * @param {{panel: HTMLElement, label: HTMLInputElement, save: HTMLButtonElement,
   *     status: HTMLElement}} elements The parts of the page to use.
   * @param {{onLabel: (id: string, label: string) => void, onSave: () => void}} actions
   */
  constructor(elements, { onLabel, onSave }) {
    this.#elements = elements;
    this.#onLabel = onLabel;

    elements.label.addEventListener("change", () => this.commit());
    elements.save.addEventListener("click", onSave);
  }

  /** Show the label of the selected node or connector. Hidden if there is none. */
  show(item) {
    const id = item?.id ?? null;
    const label = item?.label ?? "";

    // Leave half typed text alone unless something else is now shown.
    if (id !== this.#shownId || label !== this.#shownLabel) {
      this.#elements.label.value = label;
    }
    this.#shownId = id;
    this.#shownLabel = label;
    this.#elements.panel.hidden = id === null;
  }

  /** Apply text that was typed but not yet confirmed with Enter. */
  commit() {
    const typed = this.#elements.label.value;

    if (this.#shownId !== null && typed !== this.#shownLabel) {
      this.#shownLabel = typed;
      this.#onLabel(this.#shownId, typed);
    }
  }

  /** Take the typing cursor out of the label field. */
  leaveField() {
    this.#elements.label.blur();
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
