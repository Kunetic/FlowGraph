"""Tests for the answer the viewer gets about a graph file."""

import tempfile
import unittest
from pathlib import Path

from sourcecode.server.graph_report import build_graph_report

EXAMPLE_PATH = Path(__file__).parent.parent / "data" / "example_graph.json"


class GraphReportTest(unittest.TestCase):
    """Check good and bad files."""

    def setUp(self) -> None:
        """Give every test its own empty folder."""

        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "graph.json"

    def assert_failed(self, text: str) -> None:
        """Expect no graph, and an error that mentions the given text."""

        report = build_graph_report(self.path)

        self.assertIsNone(report["graph"])
        self.assertIn(text, report["errors"][0])

    def test_good_file(self) -> None:
        """A correct graph is passed on without errors."""

        report = build_graph_report(EXAMPLE_PATH)

        self.assertEqual(report["errors"], [])
        self.assertEqual(len(report["graph"]["nodes"]), 4)

    def test_broken_json(self) -> None:
        """A file with a typing mistake is reported."""

        self.path.write_text("{", encoding="utf-8")
        self.assert_failed("not valid JSON")

    def test_rule_mistake(self) -> None:
        """A file that breaks the format rules is reported."""

        self.path.write_text('{"version": 1, "nodes": []}', encoding="utf-8")
        self.assert_failed("connectors")

    def test_missing_file(self) -> None:
        """A file that is not there is reported."""

        self.assert_failed("Cannot read")


if __name__ == "__main__":
    unittest.main()
