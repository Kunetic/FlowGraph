"""Start the graph viewer.

Run from the project folder:
    python3 -m scripts.view_graph data/example_graph.json
"""

import argparse
from pathlib import Path

from configuration.server_settings import HOST, PORT
from sourcecode.server.web_server import create_server

EDITOR_FOLDER = Path(__file__).parent.parent / "sourcecode" / "editor"


def main() -> None:
    """Serve the chosen graph until you press Ctrl+C."""

    parser = argparse.ArgumentParser(description="View a flow-graph in your browser.")
    parser.add_argument("graph_path", type=Path, help="the graph JSON file to show")
    arguments = parser.parse_args()

    # Keep answering the browser until the user stops the program.
    with create_server(arguments.graph_path, EDITOR_FOLDER, HOST, PORT) as server:
        print(f"Open http://{HOST}:{PORT} in your browser. Press Ctrl+C to stop.")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
