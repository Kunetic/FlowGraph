"""The graph file that is open in the editor.

This is the only place that knows which file that is.
"New", "Open", "Save as" and "Rename" change it, and later saves then go to the new file.
Every file that becomes the open one is also noted in the recent files, except a new graph.
A new graph lives in a temporary folder, which is deleted once another file is open.
"""

import shutil
import tempfile
import threading
from collections.abc import Callable
from pathlib import Path

from sourcecode.server.graph_file import BLANK_GRAPH, read_fingerprint, save_graph
from sourcecode.server.graph_report import build_graph_report
from sourcecode.server.graph_save import save_edited_graph
from sourcecode.server.graph_validation import find_graph_errors
from sourcecode.server.recent_files import RecentFiles
from sourcecode.server.system_dialogs import DialogError

SUFFIX = ".json"
NEW_NAME = "untitled.json"

# Windows does not allow these in file names, so no system gets to use them.
FORBIDDEN_CHARACTERS = '<>:"/\\|?*'


class GraphDocument:
    """One open graph file and the things you can do with it."""

    def __init__(self, path: Path, recent_files: RecentFiles | None = None) -> None:
        """Open the document at the given path, and note it in the recent files."""

        self._recent_files = recent_files
        self._dialog_lock = threading.Lock()
        self._is_temporary = False
        self._set_path(path)

    @property
    def path(self) -> Path:
        """The file that is currently open."""

        return self._path

    def build_report(self) -> dict:
        """Give the editor the graph, or its problems, and the file name."""

        return {**build_graph_report(self._path), "name": self._path.name,
                "isTemporary": self._is_temporary}

    def list_recent(self) -> list[dict]:
        """List the recent files other than the open one."""

        if self._recent_files is None:
            return []

        return [{"path": str(path), "name": path.name}
                for path in self._recent_files.list_files() if path != self._path]

    def save(self, graph: object, fingerprint: str) -> dict:
        """Save an edited graph to the open file."""

        return save_edited_graph(self._path, graph, fingerprint)

    def new(self) -> dict:
        """Continue with an empty graph in a temporary file."""

        return self._run_exclusively(self._create_new)

    def save_as(self, graph: object, ask_path: Callable[[Path], Path | None]) -> dict:
        """Ask where to save the graph, save it there and continue with that file."""

        errors = find_graph_errors(graph)
        if errors:
            return _result("invalid", errors=errors)

        return self._run_exclusively(lambda: self._save_to_chosen(graph, ask_path))

    def open(self, ask_path: Callable[[Path], Path | None]) -> dict:
        """Ask for another file and continue with that one."""

        return self._run_exclusively(lambda: self._open_chosen(ask_path))

    def open_recent(self, path: str) -> dict:
        """Continue with a file from the recent list, and with nothing else."""

        return self._run_exclusively(lambda: self._open_recent_file(path))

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

        chosen = ask_path(self._dialog_start())
        if chosen is None:
            return _result("cancelled")

        # The dialog did not ask about replacing a file we add the ending to.
        target = _add_suffix(chosen)
        if target != chosen and target.exists():
            return _result("invalid", errors=[f"{target.name} already exists."])

        save_graph(graph, target)
        self._set_path(target)

        return _result("saved", fingerprint=read_fingerprint(target), name=target.name)

    def _open_chosen(self, ask_path: Callable) -> dict:
        """Switch to the file the user picks, if it is a proper graph."""

        chosen = ask_path(self._dialog_start())
        if chosen is None:
            return _result("cancelled")

        return self._switch_to(chosen)

    def _open_recent_file(self, path: str) -> dict:
        """Switch to a recent file, if the path really is on the list."""

        known = [item["path"] for item in self.list_recent()]
        if path not in known:
            return _result("invalid", errors=["That file is not in the recent files."])

        return self._switch_to(Path(path))

    def _switch_to(self, chosen: Path) -> dict:
        """Continue with another file, unless it is not a proper graph."""

        # A broken file is refused, so the current one stays open.
        errors = build_graph_report(chosen)["errors"]
        if errors:
            return _result("invalid", errors=errors)
        self._set_path(chosen)

        return _result("opened", name=chosen.name)

    def _create_new(self) -> dict:
        """Write an empty graph to a temporary folder and switch to it."""

        path = Path(tempfile.mkdtemp(prefix="flowgraph-")) / NEW_NAME
        save_graph(BLANK_GRAPH, path)
        self._set_path(path, is_temporary=True)

        return _result("opened", name=path.name)

    def _dialog_start(self) -> Path:
        """Where the file dialogs start: next to the open file, or home for a new graph."""

        return Path.home() / NEW_NAME if self._is_temporary else self._path

    def _set_path(self, path: Path, is_temporary: bool = False) -> None:
        """Make this the open file, and remember it as a recent one unless it is temporary."""

        path = path.resolve()

        # A new graph that was left behind is not needed anymore, unless it was saved next to it.
        if self._is_temporary and self._path.parent not in path.parents:
            shutil.rmtree(self._path.parent, ignore_errors=True)

        self._path = path
        self._is_temporary = is_temporary
        if self._recent_files is not None and not is_temporary:
            self._recent_files.add(self._path)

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
        self._set_path(target)

        return _result("renamed", name=target.name)


def _add_suffix(path: Path) -> Path:
    """Make sure a file name ends in .json."""

    return path if path.suffix.lower() == SUFFIX else path.with_name(path.name + SUFFIX)


def _result(status: str, fingerprint: str | None = None, errors: list[str] | None = None,
            name: str | None = None) -> dict:
    """Make the answer to a file request."""

    return {"status": status, "fingerprint": fingerprint, "errors": errors or [], "name": name}
