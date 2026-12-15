"""Start the graph editor and open it in your browser.

Run from the project folder:
    python3 -m scripts.start_editor [graph.json]

Without a graph file it opens data/untitled.json, which starts out empty.
If the editor is already running, it only opens the browser.
With --no-browser it never opens the browser, which suits starting at login.
"""

import argparse
import webbrowser
from pathlib import Path

from configuration.server_settings import HOST, PORT, RECENT_FILES_LIMIT, RECENT_FILES_PATH
from sourcecode.server.editor_launch import create_blank_graph_if_missing, is_port_in_use
from sourcecode.server.recent_files import RecentFiles
from sourcecode.server.web_server import create_server

PROJECT_FOLDER = Path(__file__).parent.parent
EDITOR_FOLDER = PROJECT_FOLDER / "sourcecode" / "editor"
UNTITLED_PATH = PROJECT_FOLDER / "data" / "untitled.json"
ADDRESS = f"http://{HOST}:{PORT}"


def main() -> None:
    """Start the editor, or show the one that is already running."""

    parser = argparse.ArgumentParser(description="Start the flow-graph editor.")
    parser.add_argument("graph_path", type=Path, nargs="?", default=UNTITLED_PATH,
                        help="the graph JSON file to edit (default: data/untitled.json)")
    parser.add_argument("--no-browser", action="store_true",
                        help="only start the server, do not open the browser")
    arguments = parser.parse_args()

    if is_port_in_use(HOST, PORT):
        print(f"The editor is already running at {ADDRESS}, it keeps its current graph.")
        if not arguments.no_browser:
            webbrowser.open(ADDRESS)
        return

    create_blank_graph_if_missing(arguments.graph_path)

    # The browser may ask before the loop starts, the request then waits in line.
    recent_files = RecentFiles(RECENT_FILES_PATH, RECENT_FILES_LIMIT)
    with create_server(arguments.graph_path, EDITOR_FOLDER, HOST, PORT, recent_files) as server:
        print(f"Editing {arguments.graph_path}. Open {ADDRESS} if the browser does not.")
        print("Press Ctrl+C to stop.")
        if not arguments.no_browser:
            webbrowser.open(ADDRESS)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
