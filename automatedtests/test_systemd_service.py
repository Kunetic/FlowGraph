"""Tests for the login service file. Nothing is installed."""

import unittest
from pathlib import Path

from sourcecode.server.systemd_service import build_service_text


class SystemdServiceTest(unittest.TestCase):
    """Check the text that systemd would read."""

    def test_service_runs_the_launcher_without_browser_from_the_project(self) -> None:
        text = build_service_text("/usr/bin/python3", Path("/home/me/My Projects/FlowGraph"))

        self.assertIn('WorkingDirectory=/home/me/My Projects/FlowGraph', text)
        self.assertIn('ExecStart="/usr/bin/python3" -m scripts.start_editor --no-browser', text)

    def test_service_starts_once_the_desktop_display_is_known(self) -> None:
        text = build_service_text("/usr/bin/python3", Path("/home/me/FlowGraph"))

        self.assertIn("After=graphical-session.target", text)
        self.assertIn("PartOf=graphical-session.target", text)
        self.assertIn("WantedBy=graphical-session.target", text)


if __name__ == "__main__":
    unittest.main()
