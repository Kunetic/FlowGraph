// The drop down file menu behind the button in the top left corner.

export class FileMenu {
  #button;
  #list;

  /**
   * @param {HTMLButtonElement} button Opens and closes the menu.
   * @param {HTMLElement} list The menu. Each item names its action in data-action.
   * @param {Object<string, (path?: string) => void>} actions What each item does.
   *     An item may also carry a path in data-path, which its action receives.
   * @param {() => void} [onOpen] Called each time the menu is opened.
   */
  constructor(button, list, actions, onOpen = () => {}) {
    this.#button = button;
    this.#list = list;

    button.addEventListener("click", () => {
      if (list.hidden) {
        onOpen();
      }
      this.#setOpen(list.hidden);
    });

    list.addEventListener("click", (event) => {
      const item = event.target.closest("[data-action]");
      if (item !== null) {
        this.#setOpen(false);
        actions[item.dataset.action](item.dataset.path);
      }
    });
    this.#closeWhenLeft();
  }

  /** Clicking elsewhere or pressing Escape closes the menu. */
  #closeWhenLeft() {
    window.addEventListener("pointerdown", (event) => {
      if (!this.#list.contains(event.target) && event.target !== this.#button) {
        this.#setOpen(false);
      }
    });

    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        this.#setOpen(false);
      }
    });
  }

  /** Show or hide the menu. */
  #setOpen(isOpen) {
    this.#list.hidden = !isOpen;
    this.#button.setAttribute("aria-expanded", String(isOpen));
  }
}
