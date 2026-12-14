"""Tests for reading and writing graph files."""

import tempfile
import unittest
from pathlib import Path

from sourcecode.server.graph_file import load_graph, save_graph

EXAMPLE_PATH = Path(__file__).parent.parent / "data" / "example_graph.json"


class GraphFileTest(unittest.TestCase):
    """Check that graphs survive a trip to disk and back."""

    def setUp(self) -> None:
        """Give every test its own empty folder."""

        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "graph.json"

    def test_saved_graph_loads_unchanged(self) -> None:
        """Nothing gets lost when saving, including special characters."""

        graph = load_graph(EXAMPLE_PATH)
        graph["nodes"][0]["label"] = "Éditeur → 編集"
        save_graph(graph, self.path)

        self.assertEqual(load_graph(self.path), graph)

    def test_load_rejects_nan(self) -> None:
        """A file that a browser cannot read is not accepted."""

        self.path.write_text('{"x": NaN}', encoding="utf-8")

        with self.assertRaises(ValueError):
            load_graph(self.path)

    def test_failed_save_keeps_old_file(self) -> None:
        """A bad value does not damage the file that was already there."""

        save_graph({"version": 1}, self.path)
        with self.assertRaises(ValueError):
            save_graph({"version": float("nan")}, self.path)

        self.assertEqual(load_graph(self.path), {"version": 1})


if __name__ == "__main__":
    unittest.main()
