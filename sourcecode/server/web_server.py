"""A small web server for the graph viewer.

It hands the browser the editor page and the graph, and takes back edited graphs.
It reads the graph file again on every request, so a page reload shows changes.
"""

import json
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from sourcecode.server.graph_document import GraphDocument
from sourcecode.server.recent_files import RecentFiles
from sourcecode.server.system_dialogs import ask_new_name, ask_open_path, ask_save_path

GRAPH_ADDRESS = "/api/graph"
NEW_ADDRESS = "/api/graph/new"
OPEN_ADDRESS = "/api/graph/open"
SAVE_AS_ADDRESS = "/api/graph/save-as"
RENAME_ADDRESS = "/api/graph/rename"
RECENT_ADDRESS = "/api/graph/recent"
OPEN_RECENT_ADDRESS = "/api/graph/open-recent"
MAX_UPLOAD_BYTES = 10_000_000
STATUS_CODES = {
    "saved": HTTPStatus.OK,
    "opened": HTTPStatus.OK,
    "renamed": HTTPStatus.OK,
    "cancelled": HTTPStatus.OK,
    "busy": HTTPStatus.CONFLICT,
    "conflict": HTTPStatus.CONFLICT,
    "invalid": HTTPStatus.UNPROCESSABLE_ENTITY,
}


class GraphRequestHandler(SimpleHTTPRequestHandler):
    """Answer one request from the browser."""

    def __init__(self, *args, document: GraphDocument, **kwargs) -> None:
        """Remember which graph document to work with."""

        self.document = document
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
            self._send_json(HTTPStatus.OK, self.document.build_report())
        elif self.path == RECENT_ADDRESS:
            self._send_json(HTTPStatus.OK, {"files": self.document.list_recent()})
        else:
            super().do_GET()

    def do_PUT(self) -> None:
        """Save an edited graph sent by the browser."""

        if self.path != GRAPH_ADDRESS:
            self.send_error(HTTPStatus.NOT_FOUND)
            return

        upload = self._read_upload()
        if upload is None or not {"graph", "fingerprint"} <= upload.keys():
            self.send_error(HTTPStatus.BAD_REQUEST)
            return

        self._send_result(self.document.save(upload["graph"], upload["fingerprint"]))

    def do_POST(self) -> None:
        """Run "New", "Open", "Save as" or "Rename", or open a recent file."""

        # Other websites cannot send this type without permission, which we never give.
        if self.headers.get("Content-Type") != "application/json":
            self.send_error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE)
            return

        upload = self._read_upload()
        if upload is None:
            self.send_error(HTTPStatus.BAD_REQUEST)
        elif self.path == NEW_ADDRESS:
            self._send_result(self.document.new())
        elif self.path == SAVE_AS_ADDRESS:
            self._send_result(self.document.save_as(upload.get("graph"), ask_save_path))
        elif self.path == OPEN_ADDRESS:
            self._send_result(self.document.open(ask_open_path))
        elif self.path == RENAME_ADDRESS:
            self._send_result(self.document.rename(ask_new_name))
        elif self.path == OPEN_RECENT_ADDRESS:
            self._send_result(self.document.open_recent(upload.get("path")))
        else:
            self.send_error(HTTPStatus.NOT_FOUND)

    def end_headers(self) -> None:
        """Tell the browser to always ask for fresh files."""

        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _read_upload(self) -> dict | None:
        """Get the JSON object sent with a request, or None if it makes no sense."""

        try:
            length = int(self.headers.get("Content-Length", ""))
            if not 0 < length <= MAX_UPLOAD_BYTES:
                return None
            upload = json.loads(self.rfile.read(length))
        except ValueError:
            return None

        return upload if isinstance(upload, dict) else None

    def _send_result(self, result: dict) -> None:
        """Send the outcome of a file request."""

        self._send_json(STATUS_CODES[result["status"]], result)

    def _send_json(self, status: HTTPStatus, data: dict) -> None:
        """Send data to the browser as JSON."""

        body = json.dumps(data).encode("utf-8")

        # Describe what is coming, then send it.
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def create_server(graph_path: Path, editor_folder: Path, host: str, port: int,
                  recent_files: RecentFiles | None = None) -> ThreadingHTTPServer:
    """Set up a server for one graph, ready to be started."""

    document = GraphDocument(graph_path, recent_files)
    handler = partial(GraphRequestHandler, document=document,
                      directory=str(editor_folder))

    return ThreadingHTTPServer((host, port), handler)
