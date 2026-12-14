"""Show the operating system's own dialogs.

A web page cannot choose where to write a file, so the server asks the user for it.
Each system has a built in way to show dialogs: zenity on Linux (GNOME),
AppleScript on macOS and PowerShell on Windows.
"""

import os
import platform
import subprocess
from pathlib import Path

# The exit code each system uses when the user presses Cancel.
CANCEL_CODES = {"Linux": 1, "Darwin": 1, "Windows": 3}

MAC_SAVE_SCRIPT = """on run argv
  set chosen to choose file name with prompt "Save graph as" \
default name (item 1 of argv) default location (POSIX file (item 2 of argv))
  return POSIX path of chosen
end run"""

MAC_NAME_SCRIPT = """on run argv
  set answer to display dialog "New file name:" default answer (item 1 of argv) \
with title "Rename graph"
  return text returned of answer
end run"""

MAC_OPEN_SCRIPT = """on run argv
  set chosen to choose file with prompt "Open graph" \
default location (POSIX file (item 1 of argv))
  return POSIX path of chosen
end run"""

# Names are passed in environment variables, so they are never run as code.
WINDOWS_SAVE_SCRIPT = """
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.SaveFileDialog
$dialog.InitialDirectory = $env:FLOWGRAPH_FOLDER
$dialog.FileName = $env:FLOWGRAPH_NAME
$dialog.Filter = 'Flow-graph (*.json)|*.json'
if ($dialog.ShowDialog() -ne 'OK') { exit 3 }
Write-Output $dialog.FileName
"""

WINDOWS_OPEN_SCRIPT = """
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.OpenFileDialog
$dialog.InitialDirectory = $env:FLOWGRAPH_FOLDER
$dialog.Filter = 'Flow-graph (*.json)|*.json'
if ($dialog.ShowDialog() -ne 'OK') { exit 3 }
Write-Output $dialog.FileName
"""

WINDOWS_NAME_SCRIPT = """
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName Microsoft.VisualBasic
$name = [Microsoft.VisualBasic.Interaction]::InputBox(
    'New file name:', 'Rename graph', $env:FLOWGRAPH_NAME)
if (-not $name) { exit 3 }
Write-Output $name
"""


class DialogError(Exception):
    """A dialog could not be shown."""


def ask_save_path(current: Path) -> Path | None:
    """Let the user pick where to save. Gives None if they cancel."""

    system = platform.system()
    answer = _run_dialog(system, *_build_save_command(system, current))

    return None if answer is None else Path(answer)


def ask_open_path(current: Path) -> Path | None:
    """Let the user pick a file to open. Gives None if they cancel."""

    system = platform.system()
    answer = _run_dialog(system, *_build_open_command(system, current.parent))

    return None if answer is None else Path(answer)


def ask_new_name(current_name: str) -> str | None:
    """Let the user type a new file name. Gives None if they cancel."""

    system = platform.system()

    return _run_dialog(system, *_build_name_command(system, current_name))


def _build_save_command(system: str, current: Path) -> tuple[list[str], dict]:
    """Make the command and extra settings for a "Save as" dialog."""

    if system == "Darwin":
        return ["osascript", "-e", MAC_SAVE_SCRIPT, current.name, str(current.parent)], {}
    if system == "Windows":
        settings = {"FLOWGRAPH_NAME": current.name, "FLOWGRAPH_FOLDER": str(current.parent)}
        return _build_powershell(WINDOWS_SAVE_SCRIPT), settings

    return ["zenity", "--file-selection", "--save",
            "--title=Save graph as", f"--filename={current}"], {}


def _build_open_command(system: str, folder: Path) -> tuple[list[str], dict]:
    """Make the command and extra settings for an "Open" dialog."""

    if system == "Darwin":
        return ["osascript", "-e", MAC_OPEN_SCRIPT, str(folder)], {}
    if system == "Windows":
        return _build_powershell(WINDOWS_OPEN_SCRIPT), {"FLOWGRAPH_FOLDER": str(folder)}

    # The slash at the end makes zenity start inside the folder.
    return ["zenity", "--file-selection", "--title=Open graph", f"--filename={folder}/"], {}


def _build_name_command(system: str, current_name: str) -> tuple[list[str], dict]:
    """Make the command and extra settings for a text box."""

    if system == "Darwin":
        return ["osascript", "-e", MAC_NAME_SCRIPT, current_name], {}
    if system == "Windows":
        return _build_powershell(WINDOWS_NAME_SCRIPT), {"FLOWGRAPH_NAME": current_name}

    return ["zenity", "--entry", "--title=Rename graph",
            "--text=New file name:", f"--entry-text={current_name}"], {}


def _build_powershell(script: str) -> list[str]:
    """Make the command that runs a PowerShell script with window support."""

    return ["powershell", "-NoProfile", "-STA", "-Command", script]


def _run_dialog(system: str, command: list[str], settings: dict) -> str | None:
    """Show a dialog and wait for the answer. Gives None if the user cancels."""

    try:
        result = subprocess.run(command, env={**os.environ, **settings},
                                capture_output=True, encoding="utf-8", check=False)
    except FileNotFoundError as error:
        raise DialogError(f"Cannot show a dialog, {command[0]} is not installed.") from error

    if result.returncode == 0:
        return result.stdout.rstrip("\r\n")

    if result.returncode != CANCEL_CODES.get(system, 1) or _is_hidden_error(system, result.stderr):
        raise DialogError(f"The dialog failed: {result.stderr.strip()}")

    return None


def _is_hidden_error(system: str, errors: str) -> bool:
    """Spot real errors that use the same exit code as Cancel."""

    if system == "Darwin":
        return "-128" not in errors
    if system == "Windows":
        return False

    return "open display" in errors
