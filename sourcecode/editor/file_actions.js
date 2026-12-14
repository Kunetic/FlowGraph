// What happens when you save.

export class FileActions {
  #store;
  #toolbar;
  #labelEditor;

  /**
   * @param {import("./graph_store.js").GraphStore} store
   * @param {import("./toolbar.js").Toolbar} toolbar
   * @param {import("./label_editor.js").LabelEditor} labelEditor
   */
  constructor(store, toolbar, labelEditor) {
    this.#store = store;
    this.#toolbar = toolbar;
    this.#labelEditor = labelEditor;
  }

  /** Write the graph to the file and report any problem. */
  async save() {
    this.#labelEditor.commit();
    this.#toolbar.setStatus("");

    try {
      this.#report(await this.#store.save());
    } catch (error) {
      this.#toolbar.setStatus(`Not saved: ${error.message}`);
    }
  }

  /** Explain why the server did not save. */
  #report(result) {
    if (result?.status === "conflict") {
      this.#toolbar.setStatus("Not saved: the file changed on disk. "
        + "Reload the page to get the new version. Your unsaved changes will be lost.");
    } else if (result?.status === "invalid") {
      this.#toolbar.setStatus(`Not saved: ${result.errors.join(" ")}`);
    }
  }
}
