"""The graph file that is open in the editor.

This is the only place that knows which file that is.
"Open", "Save as" and "Rename" change it, and later saves then go to the new file.
"""

import threading
from collections.abc import Callable
from pathlib import Path

from sourcecode.server.graph_file import read_fingerprint, save_graph
from sourcecode.server.graph_report import build_graph_report
from sourcecode.server.graph_save import save_edited_graph
from sourcecode.server.graph_validation import find_graph_errors
from sourcecode.server.system_dialogs import DialogError

SUFFIX = ".json"

# Windows does not allow these in file names, so no system gets to use them.
FORBIDDEN_CHARACTERS = '<>:"/\\|?*'


class GraphDocument:
    """One open graph file and the things you can do with it."""

    def __init__(self, path: Path) -> None:
        """Open the document at the given path."""

        self._path = path.resolve()
        self._dialog_lock = threading.Lock()

    @property
    def path(self) -> Path:
        """The file that is currently open."""

        return self._path

    def build_report(self) -> dict:
        """Give the editor the graph, or its problems, and the file name."""

        return {**build_graph_report(self._path), "name": self._path.name}

    def save(self, graph: object, fingerprint: str) -> dict:
        """Save an edited graph to the open file."""

        return save_edited_graph(self._path, graph, fingerprint)

    def save_as(self, graph: object, ask_path: Callable[[Path], Path | None]) -> dict:
        """Ask where to save the graph, save it there and continue with that file."""

        errors = find_graph_errors(graph)
        if errors:
            return _result("invalid", errors=errors)

        return self._run_exclusively(lambda: self._save_to_chosen(graph, ask_path))

    def open(self, ask_path: Callable[[Path], Path | None]) -> dict:
        """Ask for another file and continue with that one."""

        return self._run_exclusively(lambda: self._open_chosen(ask_path))

    def rename(self, ask_name: Callable[[str], str | None]) -> dict:
        """Ask for a new name and rename the open file."""

        return self._run_exclusively(lambda: self._rename_to_chosen(ask_name))

    def _run_exclusively(self, task: Callable[[], dict]) -> dict:
        """Do a task that shows a dialog, unless one is already open."""

        if not self._dialog_lock.acquire(blocking=False):
            return _result("busy", errors=["Another dialog is already open."])

        try:
            return task()
        except (DialogError, OSError, ValueError) as error:
            return _result("invalid", errors=[str(error)])
        finally:
            self._dialog_lock.release()

    def _save_to_chosen(self, graph: dict, ask_path: Callable) -> dict:
        """Write the graph to the file the user picks."""

        chosen = ask_path(self._path)
        if chosen is None:
            return _result("cancelled")

        # The dialog did not ask about replacing a file we add the ending to.
        target = _add_suffix(chosen)
        if target != chosen and target.exists():
            return _result("invalid", errors=[f"{target.name} already exists."])

        save_graph(graph, target)
        self._path = target.resolve()

        return _result("saved", fingerprint=read_fingerprint(target), name=target.name)

    def _open_chosen(self, ask_path: Callable) -> dict:
        """Switch to the file the user picks, if it is a proper graph."""

        chosen = ask_path(self._path)
        if chosen is None:
            return _result("cancelled")

        # A broken file is refused, so the current one stays open.
        errors = build_graph_report(chosen)["errors"]
        if errors:
            return _result("invalid", errors=errors)
        self._path = chosen.resolve()

        return _result("opened", name=chosen.name)

    def _rename_to_chosen(self, ask_name: Callable) -> dict:
        """Give the open file the name the user types."""

        name = ask_name(self._path.name)
        if name is None:
            return _result("cancelled")

        name = name.strip()
        if not name or name.startswith(".") or set(name) & set(FORBIDDEN_CHARACTERS):
            return _result("invalid", errors=[f"'{name}' cannot be used as a file name."])

        # Renaming must never replace another file. A change of capitals is fine.
        target = _add_suffix(self._path.with_name(name))
        if target.exists() and not target.samefile(self._path):
            return _result("invalid", errors=[f"{target.name} already exists."])

        self._path.rename(target)
        self._path = target

        return _result("renamed", name=target.name)


def _add_suffix(path: Path) -> Path:
    """Make sure a file name ends in .json."""

    return path if path.suffix.lower() == SUFFIX else path.with_name(path.name + SUFFIX)


def _result(status: str, fingerprint: str | None = None, errors: list[str] | None = None,
            name: str | None = None) -> dict:
    """Make the answer to a file request."""

    return {"status": status, "fingerprint": fingerprint, "errors": errors or [], "name": name}
