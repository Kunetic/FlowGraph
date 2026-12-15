"""Settings for the local web server."""

from pathlib import Path

# This address can only be reached from your own computer.
HOST = "127.0.0.1"
PORT = 8000

# The files shown under "Recent" in the file menu, and where that list is kept.
RECENT_FILES_LIMIT = 5
RECENT_FILES_PATH = Path(__file__).parent.parent / "data" / "recent_files.json"
