"""Trajna vrsta dogodkov v SQLite (#156): preživi ponovni zagon simulatorja.

Dogodek se zapiše pred prvim pošiljanjem in izbriše šele, ko ga gateway sprejme (2xx) ali trajno
zavrne. Po ponovnem zagonu se pošlje isto telo, torej z istim saleId oziroma measurementId, in z
istim X-Trace-Id (#200).
"""

import json
import sqlite3
from pathlib import Path


class EventQueue:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(path, autocommit=True)  # vsak zapis je takoj na disku
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS events ("
            " id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT, machine_key TEXT, body TEXT,"
            " trace_id TEXT)"
        )
        columns = [row[1] for row in self.db.execute("PRAGMA table_info(events)")]
        if "trace_id" not in columns:  # vrsta iz starejše različice: dogodki dobijo trace id
            self.db.execute("ALTER TABLE events ADD COLUMN trace_id TEXT")
            self.db.execute("UPDATE events SET trace_id = lower(hex(randomblob(16)))")

    def add(self, path: str, machine_key: str, event: dict, trace_id: str) -> None:
        self.db.execute(
            "INSERT INTO events (path, machine_key, body, trace_id) VALUES (?, ?, ?, ?)",
            (path, machine_key, json.dumps(event), trace_id),
        )

    def pending(self) -> list[tuple[int, str, str, dict, str]]:
        """Neposlani dogodki v vrstnem redu nastanka: (id, pot, ključ, dogodek, trace id)."""
        rows = self.db.execute(
            "SELECT id, path, machine_key, body, trace_id FROM events ORDER BY id"
        )
        return [(id_, path, key, json.loads(body), trace) for id_, path, key, body, trace in rows]

    def remove(self, event_id: int) -> None:
        self.db.execute("DELETE FROM events WHERE id = ?", (event_id,))
