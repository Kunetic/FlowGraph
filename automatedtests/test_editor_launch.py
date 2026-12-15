"""Tests for the editor start-up helpers."""

import json
import socket
import tempfile
import unittest
from pathlib import Path

from sourcecode.server.editor_launch import create_blank_graph_if_missing, is_port_in_use
from sourcecode.server.graph_validation import find_graph_errors


class EditorLaunchTest(unittest.TestCase):
    """Check the port test and the blank graph."""

    def test_port_in_use_only_while_something_listens(self) -> None:
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            port = listener.getsockname()[1]
            self.assertTrue(is_port_in_use("127.0.0.1", port))

        self.assertFalse(is_port_in_use("127.0.0.1", port))

    def test_blank_graph_is_valid_and_made_in_new_folders(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "new" / "untitled.json"
            create_blank_graph_if_missing(path)
            self.assertEqual(find_graph_errors(json.loads(path.read_text())), [])

    def test_existing_graph_is_left_alone(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "mine.json"
            path.write_text("keep me")
            create_blank_graph_if_missing(path)
            self.assertEqual(path.read_text(), "keep me")


if __name__ == "__main__":
    unittest.main()
