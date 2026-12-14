"""A small web server for the graph viewer.

It hands the browser the editor page and the graph, and takes back edited graphs.
It reads the graph file again on every request, so a page reload shows changes.
"""

import json
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from sourcecode.server.graph_report import build_graph_report
from sourcecode.server.graph_save import save_edited_graph

GRAPH_ADDRESS = "/api/graph"
MAX_UPLOAD_BYTES = 10_000_000
SAVE_STATUS_CODES = {
    "saved": HTTPStatus.OK,
    "conflict": HTTPStatus.CONFLICT,
    "invalid": HTTPStatus.UNPROCESSABLE_ENTITY,
}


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
            self._send_json(HTTPStatus.OK, build_graph_report(self.graph_path))
        else:
            super().do_GET()

    def do_PUT(self) -> None:
        """Save an edited graph sent by the browser."""

        if self.path != GRAPH_ADDRESS:
            self.send_error(HTTPStatus.NOT_FOUND)
            return

        upload = self._read_upload()
        if upload is None:
            self.send_error(HTTPStatus.BAD_REQUEST)
            return

        graph, fingerprint = upload
        result = save_edited_graph(self.graph_path, graph, fingerprint)
        self._send_json(SAVE_STATUS_CODES[result["status"]], result)

    def end_headers(self) -> None:
        """Tell the browser to always ask for fresh files."""

        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _read_upload(self) -> tuple | None:
        """Get the graph and fingerprint from a request, or None if it makes no sense."""

        try:
            length = int(self.headers.get("Content-Length", ""))
            if not 0 < length <= MAX_UPLOAD_BYTES:
                return None
            upload = json.loads(self.rfile.read(length))
            return upload["graph"], upload["fingerprint"]
        except (ValueError, KeyError, TypeError):
            return None

    def _send_json(self, status: HTTPStatus, data: dict) -> None:
        """Send data to the browser as JSON."""

        body = json.dumps(data).encode("utf-8")

        # Describe what is coming, then send it.
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def create_server(graph_path: Path, editor_folder: Path,
                  host: str, port: int) -> ThreadingHTTPServer:
    """Set up a server for one graph, ready to be started."""

    handler = partial(GraphRequestHandler, graph_path=graph_path, directory=str(editor_folder))

    return ThreadingHTTPServer((host, port), handler)
