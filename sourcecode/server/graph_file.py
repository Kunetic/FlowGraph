"""Read and write flow-graph files.

A flow-graph is saved as a JSON text file.
The server uses this module to get a graph from disk and to put it back.
It does not check if the graph makes sense, graph_validation.py does that.
"""

import json
from pathlib import Path


def load_graph(path: Path) -> dict:
    """Read a graph file, so the rest of the program can work with it."""

    text = path.read_text(encoding="utf-8")

    return json.loads(text, parse_constant=_reject_constant)


def save_graph(graph: dict, path: Path) -> None:
    """Write a graph to a file that is easy to read for people and AIs."""

    # Build the full text first, so a bad value cannot leave a half written file.
    text = json.dumps(graph, indent=2, ensure_ascii=False, allow_nan=False)
    path.write_text(f"{text}\n", encoding="utf-8")


def _reject_constant(name: str) -> None:
    """Stop on values such as NaN, which a web browser cannot read."""

    raise ValueError(f"{name} is not allowed in a graph file.")
