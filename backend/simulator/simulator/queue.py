"""Trajna vrsta dogodkov v SQLite (#156): preživi ponovni zagon simulatorja.

Dogodek se zapiše pred prvim pošiljanjem in izbriše šele, ko ga gateway sprejme (2xx) ali trajno
zavrne. Po ponovnem zagonu se pošlje isto telo, torej z istim saleId oziroma measurementId.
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
            " id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT, machine_key TEXT, body TEXT)"
        )

    def add(self, path: str, machine_key: str, event: dict) -> None:
        self.db.execute(
            "INSERT INTO events (path, machine_key, body) VALUES (?, ?, ?)",
            (path, machine_key, json.dumps(event)),
        )

    def pending(self) -> list[tuple[int, str, str, dict]]:
        """Neposlani dogodki v vrstnem redu nastanka: (id, pot, ključ avtomata, dogodek)."""
        rows = self.db.execute("SELECT id, path, machine_key, body FROM events ORDER BY id")
        return [(id_, path, key, json.loads(body)) for id_, path, key, body in rows]

    def remove(self, event_id: int) -> None:
        self.db.execute("DELETE FROM events WHERE id = ?", (event_id,))
