// What the file menu does: New, Open, Open recent, Save, Save as and Rename.
// A new graph has no place of its own yet, so Save and Rename ask where to save it.

import {
  newGraphFile, openGraphFile, openRecentFile, renameGraphFile, saveGraphAs,
} from "./graph_client.js";

export class FileActions {
  #store;
  #topBar;
  #labelEditor;
  #isTemporary;

  /**
   * @param {import("./graph_store.js").GraphStore} store
   * @param {import("./top_bar.js").TopBar} topBar
   * @param {import("./label_editor.js").LabelEditor} labelEditor
   * @param {boolean} isTemporary Whether the open file is a new graph in a temporary folder.
   */
  constructor(store, topBar, labelEditor, isTemporary) {
    this.#store = store;
    this.#topBar = topBar;
    this.#labelEditor = labelEditor;
    this.#isTemporary = isTemporary;
  }

  /** Switch to an empty graph. */
  async newFile() {
    await this.#switchFile(newGraphFile);
  }

  /** Switch to a file picked in the system's dialog. */
  async open() {
    await this.#switchFile(openGraphFile);
  }

  /**
   * Switch to a file from the recent list.
   *
   * @param {string} path The file to open.
   */
  async openRecent(path) {
    await this.#switchFile(() => openRecentFile(path));
  }

  /** Ask before dropping edits, then switch to the file the request gives. */
  async #switchFile(request) {
    this.#labelEditor.commit();
    if (this.#store.hasUnsavedChanges && !window.confirm("Discard unsaved changes?")) {
      return;
    }

    await this.#run("Not opened", async () => {
      const result = await request();

      // Loading the page again starts afresh with the new file.
      if (result.status === "opened") {
        this.#store.discardChanges();
        window.location.replace(window.location.pathname);
      }
      return result;
    });
  }

  /** Write the graph to the open file. */
  async save() {
    if (this.#isTemporary) {
      await this.saveAs();
      return;
    }
    await this.#run("Not saved", () => this.#store.save());
  }

  /** Write the graph to a file picked in the system's dialog. */
  async saveAs() {
    await this.#run("Not saved", async () => {
      const result = await this.#store.saveAs(saveGraphAs);
      if (result?.status === "saved") {
        this.#isTemporary = false;
      }
      return result;
    });
  }

  /** Give the open file another name. */
  async rename() {
    if (this.#isTemporary) {
      await this.saveAs();
      return;
    }
    await this.#run("Not renamed", renameGraphFile);
  }

  /** Do a file task and report how it went. */
  async #run(failure, task) {
    this.#labelEditor.commit();
    this.#topBar.setStatus("");

    try {
      this.#report(failure, await task());
    } catch (error) {
      this.#topBar.setStatus(`${failure}: ${error.message}`);
    }
  }

  /** Show the new file name, or explain what went wrong. */
  #report(failure, result) {
    if (result?.name) {
      this.#topBar.setFileName(result.name);
    }

    if (result?.status === "conflict") {
      this.#topBar.setStatus(`${failure}: the file changed on disk. `
        + "Reload the page to get the new version. Your unsaved changes will be lost.");
    } else if (result?.errors.length > 0) {
      this.#topBar.setStatus(`${failure}: ${result.errors.join(" ")}`);
    }
  }
}
