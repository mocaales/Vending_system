"""Zapiše specifikacijo monitorja iz kode v openapi.yaml (test preveri, da se ujemata).

Uporaba (v mapi backend/status-monitor-nejc): python export_openapi.py
"""

from pathlib import Path

import yaml
from app.main import app

SPEC = Path(__file__).parent / "openapi.yaml"

text = yaml.safe_dump(app.openapi(), sort_keys=False, allow_unicode=True)
SPEC.write_text(text, encoding="utf-8", newline="\n")
print(f"Written {SPEC.name}")
