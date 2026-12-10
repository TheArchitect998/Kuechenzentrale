import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from database import verify_database


class VerifyDatabaseTests(unittest.TestCase):
    def test_accepts_a_valid_database(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / "backup.db"
            with closing(sqlite3.connect(path)) as connection:
                connection.execute("CREATE TABLE recipes (id INTEGER PRIMARY KEY)")
            verify_database(path)

    def test_rejects_a_non_database_file(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / "invalid.db"
            path.write_text("not a SQLite database", encoding="utf-8")
            with self.assertRaises(sqlite3.DatabaseError):
                verify_database(path)


if __name__ == "__main__":
    unittest.main()
