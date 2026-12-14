"""Tests for "Save as" and "Rename"."""

import shutil
import tempfile
import unittest
from pathlib import Path

from sourcecode.server.graph_document import GraphDocument
from sourcecode.server.graph_file import load_graph
from sourcecode.server.system_dialogs import DialogError

EXAMPLE_PATH = Path(__file__).parent.parent / "data" / "example_graph.json"


class GraphDocumentTest(unittest.TestCase):
    """Answer the dialogs in code and check what happens to the files."""

    def setUp(self) -> None:
        """Open a copy of the example."""

        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name).resolve()
        shutil.copy(EXAMPLE_PATH, self.folder / "graph.json")

        self.document = GraphDocument(self.folder / "graph.json")
        self.graph = load_graph(self.document.path)

    def names(self) -> list[str]:
        """List the files in the folder."""

        return sorted(path.name for path in self.folder.iterdir())

    def test_save_as_continues_in_new_file(self) -> None:
        """The new file is written and becomes the open one."""

        result = self.document.save_as(self.graph, lambda current: self.folder / "copy")

        self.assertEqual(result["status"], "saved")
        self.assertEqual(self.names(), ["copy.json", "graph.json"])
        self.assertEqual(self.document.path, self.folder / "copy.json")
        self.assertEqual(self.document.save(self.graph, result["fingerprint"])["status"], "saved")

    def test_save_as_does_not_replace_a_file_behind_your_back(self) -> None:
        """Adding .json to the picked name never overwrites an existing file."""

        result = self.document.save_as(self.graph, lambda current: self.folder / "graph")

        self.assertEqual(result["status"], "invalid")

    def test_cancel_changes_nothing(self) -> None:
        """Pressing Cancel in either dialog leaves things as they were."""

        self.assertEqual(self.document.save_as(self.graph, lambda _: None)["status"], "cancelled")
        self.assertEqual(self.document.rename(lambda _: None)["status"], "cancelled")
        self.assertEqual(self.names(), ["graph.json"])

    def test_open_switches_to_another_graph(self) -> None:
        """The picked file becomes the open one."""

        other = self.folder / "other.json"
        shutil.copy(EXAMPLE_PATH, other)

        self.assertEqual(self.document.open(lambda _: other)["status"], "opened")
        self.assertEqual(self.document.path, other)

    def test_open_refuses_broken_file(self) -> None:
        """A file that is not a graph leaves the current one open."""

        (self.folder / "bad.json").write_text("{}", encoding="utf-8")

        result = self.document.open(lambda _: self.folder / "bad.json")

        self.assertEqual(result["status"], "invalid")
        self.assertEqual(self.document.path, self.folder / "graph.json")

    def test_rename(self) -> None:
        """The file gets the new name, including a change of capitals only."""

        for name in ("other", "Other.json"):
            self.assertEqual(self.document.rename(lambda _: name)["status"], "renamed")

        self.assertEqual(self.names(), ["Other.json"])

    def test_rename_refuses_bad_names(self) -> None:
        """Folders, hidden files and taken names are not accepted."""

        (self.folder / "taken.json").write_text("{}", encoding="utf-8")

        for name in ("", "../out", "a\\b", ".hidden", "what?", "taken"):
            self.assertEqual(self.document.rename(lambda _: name)["status"], "invalid", name)
        self.assertEqual(self.names(), ["graph.json", "taken.json"])

    def test_missing_dialog_is_reported(self) -> None:
        """A system without a dialog program gets an explanation."""

        def fail(_: str) -> None:
            raise DialogError("no dialogs here")

        self.assertEqual(self.document.rename(fail)["errors"], ["no dialogs here"])


if __name__ == "__main__":
    unittest.main()
