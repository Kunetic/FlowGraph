"""Save a graph that was edited in the browser.

People and AIs can work on the same file.
So a save is only accepted if the file is still the one the browser started from.
"""

import threading
from pathlib import Path

from sourcecode.server.graph_file import read_fingerprint, save_graph
from sourcecode.server.graph_validation import find_graph_errors

# Only one save at a time, so two browser tabs cannot overwrite each other.
_save_lock = threading.Lock()


def save_edited_graph(path: Path, graph: object, fingerprint: str) -> dict:
    """Write an edited graph to disk, unless it is broken or out of date.

    The "status" of the answer is "saved", "conflict" or "invalid".
    """

    errors = find_graph_errors(graph)
    if errors:
        return _result("invalid", errors=errors)

    with _save_lock:
        return _save_if_unchanged(path, graph, fingerprint)


def _save_if_unchanged(path: Path, graph: dict, fingerprint: str) -> dict:
    """Write the graph if nobody else has touched the file."""

    try:
        if read_fingerprint(path) != fingerprint:
            return _result("conflict", errors=["The file was changed on disk."])
        save_graph(graph, path)
        return _result("saved", fingerprint=read_fingerprint(path))
    except (OSError, ValueError) as error:
        return _result("invalid", errors=[f"Cannot save {path}: {error}"])


def _result(status: str, fingerprint: str | None = None, errors: list[str] | None = None) -> dict:
    """Make the answer to a save request."""

    return {"status": status, "fingerprint": fingerprint, "errors": errors or []}
