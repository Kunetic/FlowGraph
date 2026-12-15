// The "Recent" entries at the bottom of the file menu.

import { fetchRecentFiles } from "./graph_client.js";

export class RecentMenuItems {
  #list;

  /** @param {HTMLElement} list The file menu, which gets the entries. */
  constructor(list) {
    this.#list = list;
  }

  /** Replace the entries by the files that were opened recently. */
  async refresh() {
    let files = [];

    try {
      files = await fetchRecentFiles();
    } catch {
      // The menu still works without this list.
    }

    this.#list.querySelectorAll("[data-recent]").forEach((item) => item.remove());
    if (files.length > 0) {
      this.#list.append(this.#heading(), ...files.map((file) => this.#item(file)));
    }
  }

  /** The small title above the entries. */
  #heading() {
    const heading = document.createElement("li");
    heading.dataset.recent = "";
    heading.className = "menu-heading";
    heading.textContent = "Recent";
    return heading;
  }

  /** One entry that opens a file. The full path shows when you hover. */
  #item(file) {
    const item = document.createElement("li");
    item.dataset.recent = "";

    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = "openRecent";
    button.dataset.path = file.path;
    button.title = file.path;
    button.textContent = file.name;

    item.append(button);
    return item;
  }
}
