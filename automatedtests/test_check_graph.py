"""Tests for the graph check command."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

PROJECT_FOLDER = Path(__file__).parent.parent
EXAMPLE_PATH = PROJECT_FOLDER / "data" / "example_graph.json"


class CheckGraphTest(unittest.TestCase):
    """Run the command like an agent would."""

    def check(self, path: Path) -> subprocess.CompletedProcess:
        return subprocess.run([sys.executable, "-m", "scripts.check_graph", str(path)],
                              cwd=PROJECT_FOLDER, capture_output=True, text=True)

    def test_valid_graph_passes(self) -> None:
        result = self.check(EXAMPLE_PATH)
        self.assertEqual(result.returncode, 0)
        self.assertIn("valid", result.stdout)

    def test_invalid_graph_lists_the_problem(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "bad.json"
            path.write_text('{"version": 1, "nodes": [{"id": "a", "parent": "x"}], '
                            '"connectors": []}')
            result = self.check(path)
        self.assertEqual(result.returncode, 1)
        self.assertIn("'x', which is not a node", result.stdout)

    def test_missing_file_fails(self) -> None:
        self.assertEqual(self.check(Path("/no/such/graph.json")).returncode, 1)


if __name__ == "__main__":
    unittest.main()
