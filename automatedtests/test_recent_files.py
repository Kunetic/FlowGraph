"""Tests for the list of recently opened files."""

import tempfile
import unittest
from pathlib import Path

from sourcecode.server.recent_files import RecentFiles


class RecentFilesTest(unittest.TestCase):
    """Use a real folder, because the list lives in a file."""

    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name).resolve()
        self.recent = RecentFiles(self.folder / "state" / "recent.json", limit=2)

    def make(self, name: str) -> Path:
        path = self.folder / name
        path.write_text("{}")
        return path

    def test_newest_first_without_repeats_and_within_the_limit(self) -> None:
        a, b, c = self.make("a.json"), self.make("b.json"), self.make("c.json")

        for path in (a, b, a, c):
            self.recent.add(path)

        self.assertEqual(self.recent.list_files(), [c, a])

    def test_list_survives_a_new_object(self) -> None:
        a = self.make("a.json")
        self.recent.add(a)

        again = RecentFiles(self.folder / "state" / "recent.json", limit=2)

        self.assertEqual(again.list_files(), [a])

    def test_deleted_files_are_left_out(self) -> None:
        a, b = self.make("a.json"), self.make("b.json")
        self.recent.add(a)
        self.recent.add(b)
        a.unlink()

        self.assertEqual(self.recent.list_files(), [b])

    def test_broken_store_gives_an_empty_list_and_can_be_replaced(self) -> None:
        store = self.folder / "state" / "recent.json"
        store.parent.mkdir()
        store.write_text("not json")
        self.assertEqual(self.recent.list_files(), [])

        a = self.make("a.json")
        self.recent.add(a)

        self.assertEqual(self.recent.list_files(), [a])


if __name__ == "__main__":
    unittest.main()
