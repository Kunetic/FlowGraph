"""Read and write flow-graph files.

A flow-graph is saved as a JSON text file.
The server uses this module to get a graph from disk and to put it back.
It does not check if the graph makes sense, graph_validation.py does that.
"""

import hashlib
import json
from pathlib import Path

BLANK_GRAPH = {"version": 1, "nodes": [], "connectors": []}


def load_graph(path: Path) -> dict:
    """Read a graph file, so the rest of the program can work with it."""

    text = path.read_text(encoding="utf-8")

    return json.loads(text, parse_constant=_reject_constant)


def save_graph(graph: dict, path: Path) -> None:
    """Write a graph to a file that is easy to read for people and AIs."""

    # Build the full text first, so a bad value cannot leave a half written file.
    text = json.dumps(graph, indent=2, ensure_ascii=False, allow_nan=False)

    # Write to a spare file and swap it in, so readers never see half a graph.
    target = path.resolve()
    spare = target.with_name(f".{target.name}.tmp")
    # The same line endings on every system keep git diffs small.
    spare.write_text(f"{text}\n", encoding="utf-8", newline="\n")
    spare.replace(target)


def read_fingerprint(path: Path) -> str:
    """Summarize a file's contents, so we can tell later if it was changed."""

    return hashlib.sha256(path.read_bytes()).hexdigest()


def _reject_constant(name: str) -> None:
    """Stop on values such as NaN, which a web browser cannot read."""

    raise ValueError(f"{name} is not allowed in a graph file.")
