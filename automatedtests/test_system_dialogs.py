"""Tests for the dialog commands of each operating system.

No real dialog is shown. Only Linux has been tried by hand.
"""

import subprocess
import unittest
from pathlib import Path
from unittest import mock

from sourcecode.server import system_dialogs

SYSTEMS = ("Linux", "Darwin", "Windows")


class SystemDialogsTest(unittest.TestCase):
    """Pretend to be each system and to answer the dialog."""

    def ask(self, system: str, code: int, output: str = "", errors: str = "") -> str | None:
        """Ask for a name while faking the system and the dialog's answer."""

        answer = subprocess.CompletedProcess([], code, output, errors)

        with mock.patch("platform.system", return_value=system), \
                mock.patch("subprocess.run", return_value=answer):
            return system_dialogs.ask_new_name("graph.json")

    def test_answer(self) -> None:
        """The typed text comes back without the line ending."""

        for system in SYSTEMS:
            self.assertEqual(self.ask(system, 0, "new name\r\n"), "new name", system)

    def test_cancel(self) -> None:
        """Cancel gives no answer."""

        self.assertIsNone(self.ask("Linux", 1))
        self.assertIsNone(self.ask("Darwin", 1, errors="User canceled. (-128)"))
        self.assertIsNone(self.ask("Windows", 3))

    def test_failure(self) -> None:
        """A real error is not mistaken for Cancel."""

        cases = (("Linux", 255, "broken"), ("Linux", 1, "Failed to open display"),
                 ("Darwin", 1, "broken"), ("Windows", 1, "broken"))

        for system, code, message in cases:
            with self.assertRaises(system_dialogs.DialogError, msg=system):
                self.ask(system, code, errors=message)

    def test_names_are_never_part_of_a_script(self) -> None:
        """A strange file name is passed as data, not as code."""

        path = Path('/tmp/"; rm -rf x; ".json')

        for system in ("Darwin", "Windows"):
            command, settings = system_dialogs._build_save_command(system, path)
            script = command[2] if system == "Darwin" else command[-1]

            self.assertNotIn("rm -rf", script, system)
            self.assertIn(path.name, [*command, *settings.values()], system)


if __name__ == "__main__":
    unittest.main()
