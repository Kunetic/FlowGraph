"""Start the editor at login, so a browser bookmark to it always works (Linux only).

Run from the project folder:
    python3 -m scripts.install_autostart            install and start now
    python3 -m scripts.install_autostart --remove   stop and uninstall

Afterwards, bookmark http://127.0.0.1:8000.
"""

import argparse
import platform
import shutil
import subprocess
import sys
from pathlib import Path

from configuration.server_settings import HOST, PORT
from sourcecode.server.systemd_service import install_service, remove_service

PROJECT_FOLDER = Path(__file__).parent.parent


def main() -> None:
    """Install or remove the login service."""

    parser = argparse.ArgumentParser(description="Start the flow-graph editor at login.")
    parser.add_argument("--remove", action="store_true", help="stop and uninstall the service")
    arguments = parser.parse_args()

    # Windows and macOS have their own ways, which are not written yet.
    if platform.system() != "Linux" or shutil.which("systemctl") is None:
        sys.exit("Starting at login is only supported on Linux with systemd so far.")

    try:
        if arguments.remove:
            print("Removed." if remove_service() else "It was not installed.")
        else:
            service_path = install_service(sys.executable, PROJECT_FOLDER.resolve())
            print(f"Installed {service_path}.")
            print(f"The editor now starts at login. Bookmark http://{HOST}:{PORT}")
    except subprocess.CalledProcessError as error:
        sys.exit(f"systemctl failed: {error}")


if __name__ == "__main__":
    main()
