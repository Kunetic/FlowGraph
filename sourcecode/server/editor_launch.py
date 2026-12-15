"""Small helpers for starting the editor.

They answer two questions before the server starts:
is an editor already running, and does the graph file exist yet?
"""

import socket
from pathlib import Path

from sourcecode.server.graph_file import save_graph

BLANK_GRAPH = {"version": 1, "nodes": [], "connectors": []}
CONNECT_TIMEOUT_SECONDS = 1


def is_port_in_use(host: str, port: int) -> bool:
    """Check if something already answers on this address."""

    try:
        with socket.create_connection((host, port), timeout=CONNECT_TIMEOUT_SECONDS):
            return True
    except OSError:
        return False


def create_blank_graph_if_missing(path: Path) -> None:
    """Write an empty graph to the path, unless a file is already there."""

    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        save_graph(BLANK_GRAPH, path)
