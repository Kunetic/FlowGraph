"""The list of graph files opened recently.

The list is kept in a small JSON file, so it survives a restart of the server.
A problem with that file never stops the editor, the list is then just empty.
"""

import json
from pathlib import Path


class RecentFiles:
    """The most recently opened graph files, newest first."""

    def __init__(self, store_path: Path, limit: int) -> None:
        """Keep at most `limit` files, remembered in the file at `store_path`."""

        self._store_path = store_path
        self._limit = limit

    def add(self, path: Path) -> None:
        """Put a file at the front of the list."""

        text = str(path.resolve())
        paths = [text] + [other for other in self._read() if other != text]

        try:
            self._store_path.parent.mkdir(parents=True, exist_ok=True)
            self._store_path.write_text(json.dumps(paths[:self._limit], indent=2),
                                        encoding="utf-8", newline="\n")
        except OSError:
            pass  # Forgetting a file is better than failing to open it.

    def list_files(self) -> list[Path]:
        """Give the remembered files that still exist, newest first."""

        return [path for path in map(Path, self._read()) if path.is_file()]

    def _read(self) -> list[str]:
        """Read the stored paths, or nothing if they cannot be read."""

        try:
            paths = json.loads(self._store_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return []

        if not isinstance(paths, list):
            return []
        return [path for path in paths if isinstance(path, str)]
