"""Start the editor server at login, using a systemd user service (Linux only)."""

import subprocess
from pathlib import Path

SERVICE_NAME = "flowgraph-editor.service"
SERVICE_FOLDER = Path.home() / ".config" / "systemd" / "user"


def build_service_text(python_path: str, project_folder: Path) -> str:
    """Write the service file that runs the editor server without a browser."""

    return f"""[Unit]
Description=FlowGraph editor server

[Service]
WorkingDirectory={project_folder}
ExecStart="{python_path}" -m scripts.start_editor --no-browser
Restart=on-failure

[Install]
WantedBy=default.target
"""


def install_service(python_path: str, project_folder: Path) -> Path:
    """Write the service file, then enable it and start it now."""

    SERVICE_FOLDER.mkdir(parents=True, exist_ok=True)
    service_path = SERVICE_FOLDER / SERVICE_NAME
    service_path.write_text(build_service_text(python_path, project_folder),
                            encoding="utf-8", newline="\n")

    _run_systemctl("daemon-reload")
    _run_systemctl("enable", "--now", SERVICE_NAME)

    # A broken service file is only noticed when systemd tries to start it.
    _run_systemctl("is-active", "--quiet", SERVICE_NAME)

    return service_path


def remove_service() -> bool:
    """Stop and remove the service. Gives False if it was not installed."""

    service_path = SERVICE_FOLDER / SERVICE_NAME
    if not service_path.exists():
        return False

    _run_systemctl("disable", "--now", SERVICE_NAME)
    service_path.unlink()
    _run_systemctl("daemon-reload")

    return True


def _run_systemctl(*arguments: str) -> None:
    """Run a systemctl command for the current user, and raise if it fails."""

    subprocess.run(["systemctl", "--user", *arguments], check=True)
