// Holds the graph being edited. It is the only place that changes it.
// It remembers earlier versions for undo, and whether there is anything to save.

export class GraphStore {
  #graph;
  #savedGraph;
  #fingerprint;
  #history = [];
  #isSaving = false;
  #send;
  #onChange;

  /**
   * @param {object} graph The graph as loaded.
   * @param {string} fingerprint Identifies the file version the graph came from.
   * @param {(graph: object, fingerprint: string) => Promise<object>} send Saves to the server.
   * @param {() => void} onChange Called after every change.
   */
  constructor(graph, fingerprint, send, onChange) {
    this.#graph = graph;
    this.#savedGraph = graph;
    this.#fingerprint = fingerprint;
    this.#send = send;
    this.#onChange = onChange;
  }

  /** The current graph. Do not change it, use apply() instead. */
  get graph() {
    return this.#graph;
  }

  /** True if the graph differs from what is in the file. */
  get hasUnsavedChanges() {
    return this.#graph !== this.#savedGraph;
  }

  /** Stop tracking unsaved changes, because the user chose to drop them. */
  discardChanges() {
    this.#savedGraph = this.#graph;
  }

  /** Take a changed graph, and remember the old one for undo. */
  apply(changedGraph) {
    if (changedGraph === this.#graph) {
      return;
    }

    this.#history.push(this.#graph);
    this.#graph = changedGraph;
    this.#onChange();
  }

  /** Go back one change. */
  undo() {
    if (this.#history.length === 0) {
      return;
    }

    this.#graph = this.#history.pop();
    this.#onChange();
  }

  /**
   * Save the graph, if there is something to save and no save is running.
   *
   * @returns {Promise<?object>} The server's answer, or null if nothing was sent.
   */
  async save() {
    if (!this.hasUnsavedChanges) {
      return null;
    }

    return this.#write((graph) => this.#send(graph, this.#fingerprint));
  }

  /**
   * Save the graph to another file, even without changes.
   *
   * @param {(graph: object) => Promise<object>} sendElsewhere Asks the server to do it.
   * @returns {Promise<?object>} The server's answer, or null if a save is already running.
   */
  async saveAs(sendElsewhere) {
    return this.#write(sendElsewhere);
  }

  /** Send the graph, and remember what is in the file if that worked. */
  async #write(send) {
    if (this.#isSaving) {
      return null;
    }

    // You may keep editing while the server works, so remember what was sent.
    const sentGraph = this.#graph;
    this.#isSaving = true;
    try {
      const result = await send(sentGraph);
      if (result.status === "saved") {
        this.#savedGraph = sentGraph;
        this.#fingerprint = result.fingerprint;
        this.#onChange();
      }
      return result;
    } finally {
      this.#isSaving = false;
    }
  }
}
