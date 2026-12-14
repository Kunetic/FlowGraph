"""A small web server for the graph viewer.

It hands the browser two things: the viewer page and the graph.
It reads the graph file again on every request, so a page reload shows changes.
"""

import json
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from sourcecode.server.graph_report import build_graph_report

GRAPH_ADDRESS = "/api/graph"


class GraphRequestHandler(SimpleHTTPRequestHandler):
    """Answer one request from the browser."""

    def __init__(self, *args, graph_path: Path, **kwargs) -> None:
        """Remember which graph file to show."""

        self.graph_path = graph_path
        super().__init__(*args, **kwargs)

    def parse_request(self) -> bool:
        """Turn away requests that were not meant for this computer."""

        if not super().parse_request():
            return False

        # A website elsewhere could point its own name at this computer to read the graph.
        host_name = self.headers.get("Host", "").rsplit(":", 1)[0]
        if host_name not in (self.server.server_address[0], "localhost"):
            self.send_error(HTTPStatus.FORBIDDEN)
            return False

        return True

    def do_GET(self) -> None:
        """Send the graph when asked for it, and a viewer file otherwise."""

        if self.path == GRAPH_ADDRESS:
            self._send_graph()
        else:
            super().do_GET()

    def end_headers(self) -> None:
        """Tell the browser to always ask for fresh files."""

        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_graph(self) -> None:
        """Send the current graph, or its problems, as JSON."""

        body = json.dumps(build_graph_report(self.graph_path)).encode("utf-8")

        # Describe what is coming, then send it.
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def create_server(graph_path: Path, editor_folder: Path,
                  host: str, port: int) -> ThreadingHTTPServer:
    """Set up a server for one graph, ready to be started."""

    handler = partial(GraphRequestHandler, graph_path=graph_path, directory=str(editor_folder))

    return ThreadingHTTPServer((host, port), handler)
