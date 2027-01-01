import argparse
import json
import sqlite3
import subprocess
import sys
import uuid
from contextlib import closing
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_BACKUP_DIR = Path.home() / "Kuechenzentrale-Backups"

_BACKUP_IN_CONTAINER = """
from pathlib import Path
import sqlite3
import sys

database_path = Path("/app/data/app.db")
if not database_path.is_file():
    raise FileNotFoundError(f"Application database does not exist: {database_path}")
source = sqlite3.connect(database_path)
target = sqlite3.connect(sys.argv[1])
try:
    source.backup(target)
    result = target.execute("PRAGMA integrity_check").fetchone()
    if result is None or result[0] != "ok":
        raise RuntimeError(f"Backup integrity check failed: {result}")
finally:
    target.close()
    source.close()
"""

_RESTORE_IN_CONTAINER = """
from contextlib import closing
import os
from pathlib import Path
import sqlite3
import sys

source_path = sys.argv[1]
target_path = Path("/app/data/app.db")
temporary_path = Path(sys.argv[2])
safety_path = Path(sys.argv[3])

def verify(connection, label):
    result = connection.execute("PRAGMA integrity_check").fetchone()
    if result is None or result[0] != "ok":
        raise RuntimeError(f"{label} integrity check failed: {result}")

try:
    with closing(sqlite3.connect(source_path)) as source:
        verify(source, "Restore source")

        if target_path.is_file():
            with closing(sqlite3.connect(target_path)) as current:
                with closing(sqlite3.connect(safety_path)) as safety:
                    current.backup(safety)
                    verify(safety, "Pre-restore safety copy")

        with closing(sqlite3.connect(temporary_path)) as restored:
            source.backup(restored)
            verify(restored, "Restored database")

    os.replace(temporary_path, target_path)
    if safety_path.is_file():
        print(f"Pre-restore safety copy: {safety_path}")
    print(f"Database restored to {target_path}")
finally:
    if temporary_path.exists():
        temporary_path.unlink()
"""


def verify_database(path: Path) -> None:
    if not path.is_file():
        raise FileNotFoundError(f"Database file does not exist: {path}")
    with closing(sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True)) as connection:
        result = connection.execute("PRAGMA integrity_check").fetchone()
    if result is None or result[0] != "ok":
        raise sqlite3.DatabaseError(f"SQLite integrity check failed for {path}: {result}")


def _compose(*arguments: str, capture_output: bool = False) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["docker", "compose", *arguments],
        cwd=ROOT,
        check=True,
        capture_output=capture_output,
        text=True,
    )


def _service_states(service: str) -> list[str]:
    output = _compose(
        "ps",
        "--all",
        "--format",
        "json",
        capture_output=True,
    ).stdout
    containers = [json.loads(line) for line in output.splitlines() if line]
    return [container["State"] for container in containers if container["Service"] == service]


def _timestamp() -> str:
    return f"{datetime.now().astimezone():%Y%m%d-%H%M%S}-{uuid.uuid4().hex[:8]}"


def create_backup(output: Path | None) -> Path:
    destination = (
        output.expanduser().resolve()
        if output is not None
        else DEFAULT_BACKUP_DIR / f"kuechenzentrale-{_timestamp()}.db"
    )
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists():
        raise FileExistsError(f"Backup destination already exists: {destination}")

    temporary_destination = destination.with_name(
        f".{destination.name}.{uuid.uuid4().hex[:8]}.partial"
    )
    container_temporary = f"/app/data/.backup-{uuid.uuid4().hex}.db"
    temporary_created = False
    try:
        if "running" not in _service_states("app"):
            raise RuntimeError("Start the app first with `docker compose up -d app`.")
        temporary_created = True
        _compose(
            "exec",
            "-T",
            "app",
            "python",
            "-c",
            _BACKUP_IN_CONTAINER,
            container_temporary,
        )
        _compose(
            "cp",
            f"app:{container_temporary}",
            str(temporary_destination),
        )
        verify_database(temporary_destination)
        temporary_destination.replace(destination)
        return destination
    finally:
        if temporary_destination.exists():
            temporary_destination.unlink()
        if temporary_created:
            cleanup = subprocess.run(
                [
                    "docker",
                    "compose",
                    "exec",
                    "-T",
                    "app",
                    "python",
                    "-c",
                    "import sys; from pathlib import Path; "
                    "Path(sys.argv[1]).unlink(missing_ok=True)",
                    container_temporary,
                ],
                cwd=ROOT,
                capture_output=True,
                text=True,
            )
            if cleanup.returncode != 0:
                print(
                    f"Warning: temporary in-volume backup could not be removed: "
                    f"{cleanup.stderr.strip()}",
                    file=sys.stderr,
                )


def restore_backup(source: Path, confirmed: bool) -> None:
    archive = source.expanduser().resolve(strict=True)
    verify_database(archive)

    app_states = _service_states("app")
    if any(state not in {"exited", "dead"} for state in app_states):
        raise RuntimeError("Stop the app first with `docker compose stop app`.")

    if not confirmed:
        if not sys.stdin.isatty():
            raise RuntimeError("Restore requires confirmation; pass --yes in non-interactive use.")
        answer = input(
            f"This will replace /app/data/app.db with {archive}. Type RESTORE to continue: "
        )
        if answer != "RESTORE":
            raise RuntimeError("Restore cancelled.")

    token = _timestamp()
    temporary_path = f"/app/data/.app.db.restore-{token}.tmp"
    safety_path = f"/app/data/app.db.before-restore-{token}.db"
    _compose(
        "run",
        "--rm",
        "--no-deps",
        "--volume",
        f"{archive.parent}:/restore:ro",
        "--entrypoint",
        "python",
        "app",
        "-c",
        _RESTORE_IN_CONTAINER,
        f"/restore/{archive.name}",
        temporary_path,
        safety_path,
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Create and restore validated SQLite backups for the Docker deployment."
    )
    commands = parser.add_subparsers(dest="command", required=True)
    backup_parser = commands.add_parser("backup", help="Create a consistent SQLite backup")
    backup_parser.add_argument("--output", type=Path, help="Backup file path")
    restore_parser = commands.add_parser(
        "restore",
        help="Restore a backup while the app is stopped",
    )
    restore_parser.add_argument("backup", type=Path, help="SQLite backup to restore")
    restore_parser.add_argument(
        "--yes",
        action="store_true",
        help="Confirm the destructive database replacement without an interactive prompt",
    )
    arguments = parser.parse_args()

    if arguments.command == "backup":
        print(f"Backup created: {create_backup(arguments.output)}")
    else:
        restore_backup(arguments.backup, arguments.yes)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
