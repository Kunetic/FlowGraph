"""Check a flow-graph file against the file format.

Run from the project folder:
    python3 -m scripts.check_graph path/to/graph.json

Prints every problem found. The exit code is 1 if there are any, otherwise 0.
"""

import argparse
import sys
from pathlib import Path

from sourcecode.server.graph_report import build_graph_report


def main() -> None:
    """Report the problems in one graph file."""

    parser = argparse.ArgumentParser(description="Check a flow-graph file.")
    parser.add_argument("graph_path", type=Path, help="the graph JSON file to check")
    arguments = parser.parse_args()

    errors = build_graph_report(arguments.graph_path)["errors"]
    for error in errors:
        print(error)

    if errors:
        sys.exit(1)
    print("The graph is valid.")


if __name__ == "__main__":
    main()
