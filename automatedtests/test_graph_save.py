"""Tests for saving an edited graph."""

import shutil
import tempfile
import unittest
from pathlib import Path

from sourcecode.server.graph_file import load_graph, read_fingerprint
from sourcecode.server.graph_save import save_edited_graph

EXAMPLE_PATH = Path(__file__).parent.parent / "data" / "example_graph.json"


class GraphSaveTest(unittest.TestCase):
    """Check what gets saved and what gets refused."""

    def setUp(self) -> None:
        """Work on a copy of the example, never on the real one."""

        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "graph.json"
        shutil.copy(EXAMPLE_PATH, self.path)

        self.graph = load_graph(self.path)
        self.graph["nodes"][0]["label"] = "Changed"
        self.fingerprint = read_fingerprint(self.path)

    def assert_refused(self, status: str, fingerprint: str) -> None:
        """Expect the save to fail and the file to stay as it was."""

        before = self.path.read_bytes()
        result = save_edited_graph(self.path, self.graph, fingerprint)

        self.assertEqual(result["status"], status)
        self.assertEqual(self.path.read_bytes(), before)

    def test_saves_change(self) -> None:
        """A good edit ends up in the file, and gives a new fingerprint."""

        result = save_edited_graph(self.path, self.graph, self.fingerprint)

        self.assertEqual(result["status"], "saved")
        self.assertEqual(load_graph(self.path), self.graph)
        self.assertEqual(result["fingerprint"], read_fingerprint(self.path))
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])

    def test_refuses_if_file_changed(self) -> None:
        """Someone else's change is not overwritten."""

        self.path.write_text(self.path.read_text(encoding="utf-8") + "\n", encoding="utf-8")
        self.assert_refused("conflict", self.fingerprint)

    def test_refuses_broken_graph(self) -> None:
        """A graph that breaks the rules is not written."""

        self.graph["connectors"][0]["to"] = "ghost"
        self.assert_refused("invalid", self.fingerprint)

    def test_refuses_value_that_cannot_be_written(self) -> None:
        """A value a browser cannot read leaves the file alone."""

        self.graph["nodes"][0]["meta"] = {"size": float("nan")}
        self.assert_refused("invalid", self.fingerprint)


if __name__ == "__main__":
    unittest.main()
