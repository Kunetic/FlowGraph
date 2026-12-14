"""Prepare a graph file for the viewer.

The viewer needs either a correct graph or a list of what is wrong with it.
This module puts that answer together for the web server.
"""

from pathlib import Path

from sourcecode.server.graph_file import load_graph, read_fingerprint
from sourcecode.server.graph_validation import find_graph_errors


def build_graph_report(path: Path) -> dict:
    """Give the viewer the graph, or the reasons it cannot be shown."""

    # Reading can fail if the file is missing or is not proper JSON.
    try:
        # Taken first: a change made while reading then blocks the next save.
        fingerprint = read_fingerprint(path)
        graph = load_graph(path)
    except OSError as error:
        return _failed_report([f"Cannot read {path}: {error.strerror}."])
    except ValueError as error:
        return _failed_report([f"{path} is not valid JSON: {error}"])

    errors = find_graph_errors(graph)
    if errors:
        return _failed_report(errors)

    return {"graph": graph, "errors": [], "fingerprint": fingerprint}


def _failed_report(errors: list[str]) -> dict:
    """Make the answer for a graph that cannot be shown."""

    return {"graph": None, "errors": errors, "fingerprint": None}
