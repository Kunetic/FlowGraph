"""Tests for what the web server hands out and what it refuses."""

import json
import shutil
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path
from unittest import mock

from sourcecode.server.recent_files import RecentFiles
from sourcecode.server.web_server import GraphRequestHandler, create_server

PROJECT_FOLDER = Path(__file__).parent.parent
EXAMPLE_PATH = PROJECT_FOLDER / "data" / "example_graph.json"
EDITOR_FOLDER = PROJECT_FOLDER / "sourcecode" / "editor"


class WebServerTest(unittest.TestCase):
    """Run a real server on a free port and ask it for things."""

    def setUp(self) -> None:
        """Start a quiet server in the background."""

        quiet = mock.patch.object(GraphRequestHandler, "log_message")
        quiet.start()
        self.addCleanup(quiet.stop)

        # Saving changes the file, so serve a copy of the example.
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        graph_path = Path(folder.name) / "graph.json"
        shutil.copy(EXAMPLE_PATH, graph_path)

        # Port 0 lets the computer pick any free port.
        self.folder = Path(folder.name)
        recent_files = RecentFiles(self.folder / "recent.json", 5)
        self.server = create_server(graph_path, EDITOR_FOLDER, "127.0.0.1", 0, recent_files)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def request(self, address: str, headers: dict | None = None) -> tuple:
        """Ask the server for one address and return status, type and body."""

        connection = HTTPConnection(*self.server.server_address)
        self.addCleanup(connection.close)
        connection.request("GET", address, headers=headers or {})
        response = connection.getresponse()

        return response.status, response.getheader("Content-Type"), response.read()

    def save(self, body: str) -> int:
        """Send a save request and return the status."""

        connection = HTTPConnection(*self.server.server_address)
        self.addCleanup(connection.close)
        connection.request("PUT", "/api/graph", body=body)

        return connection.getresponse().status

    def test_saves_graph_once_per_fingerprint(self) -> None:
        """A save works, and repeating it with the old fingerprint does not."""

        report = json.loads(self.request("/api/graph")[2])
        report["graph"]["nodes"][0]["label"] = "Changed"
        body = json.dumps(report)

        self.assertEqual(self.save(body), 200)
        self.assertEqual(self.save(body), 409)

    def test_refuses_nonsense_upload(self) -> None:
        """A save request without a graph is turned away."""

        for body in ("", "{", "[]", "{}"):
            self.assertEqual(self.save(body), 400, body)

    def post(self, address: str, body: str, content_type: str = "application/json") -> tuple:
        """Send a POST request and return status and answer."""

        connection = HTTPConnection(*self.server.server_address)
        self.addCleanup(connection.close)
        connection.request("POST", address, body=body, headers={"Content-Type": content_type})
        response = connection.getresponse()

        return response.status, response.read()

    def test_rename_switches_to_new_file(self) -> None:
        """After a rename the editor is given the new file."""

        target = "sourcecode.server.web_server.ask_new_name"
        with mock.patch(target, return_value="renamed"):
            status, _ = self.post("/api/graph/rename", "{}")

        self.assertEqual(status, 200)
        report = json.loads(self.request("/api/graph")[2])
        self.assertEqual(report["name"], "renamed.json")
        self.assertEqual(report["errors"], [])

    def test_opens_recent_file(self) -> None:
        """A file that was open before is offered, and can be opened again."""

        with mock.patch("sourcecode.server.web_server.ask_new_name", return_value="renamed"):
            self.post("/api/graph/rename", "{}")
        other = self.folder / "other.json"
        shutil.copy(EXAMPLE_PATH, other)
        with mock.patch("sourcecode.server.web_server.ask_open_path", return_value=other):
            self.post("/api/graph/open", "{}")

        files = json.loads(self.request("/api/graph/recent")[2])["files"]
        self.assertEqual([item["name"] for item in files], ["renamed.json"])

        body = json.dumps({"path": files[0]["path"]})
        self.assertEqual(self.post("/api/graph/open-recent", body)[0], 200)
        report = json.loads(self.request("/api/graph")[2])
        self.assertEqual(report["name"], "renamed.json")

        self.assertEqual(self.post("/api/graph/open-recent", '{"path": "/etc/passwd"}')[0], 422)

    def test_new_gives_empty_temporary_graph(self) -> None:
        """After New the editor is given an empty graph marked as temporary."""

        # The temporary folder goes inside the test folder, which is cleaned up.
        temporary = self.folder / "new"
        temporary.mkdir()
        with mock.patch("tempfile.mkdtemp", return_value=str(temporary)):
            self.assertEqual(self.post("/api/graph/new", "{}")[0], 200)

        report = json.loads(self.request("/api/graph")[2])
        self.assertEqual(report["graph"]["nodes"], [])
        self.assertTrue(report["isTemporary"])

    def test_other_websites_cannot_open_dialogs(self) -> None:
        """A request a foreign page could send without permission is refused."""

        with mock.patch("sourcecode.server.web_server.ask_new_name") as ask:
            status, _ = self.post("/api/graph/rename", "{}", "text/plain")

        self.assertEqual(status, 415)
        ask.assert_not_called()

    def test_serves_page(self) -> None:
        """The start address gives the viewer page."""

        status, _, body = self.request("/")

        self.assertEqual(status, 200)
        self.assertIn(b"main.js", body)

    def test_serves_script_as_javascript(self) -> None:
        """Browsers only run modules that are labelled as JavaScript."""

        _, content_type, _ = self.request("/main.js")

        self.assertIn("javascript", content_type)

    def test_serves_graph(self) -> None:
        """The graph address gives the graph."""

        _, _, body = self.request("/api/graph")

        self.assertEqual(len(json.loads(body)["graph"]["nodes"]), 4)

    def test_hides_other_files(self) -> None:
        """Files outside the viewer folder cannot be fetched."""

        for address in ("/AGENTS.md", "/../../AGENTS.md", "/%2e%2e/%2e%2e/AGENTS.md"):
            self.assertEqual(self.request(address)[0], 404, address)

    def test_refuses_other_host_names(self) -> None:
        """A request under a foreign name is turned away."""

        status, _, _ = self.request("/api/graph", {"Host": "example.com"})

        self.assertEqual(status, 403)


if __name__ == "__main__":
    unittest.main()
