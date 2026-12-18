"""A small local history file. Saving never sends calculations anywhere."""
from __future__ import annotations

from datetime import datetime
import json
import os
from pathlib import Path
import tempfile


class History:
    LIMIT = 200

    def __init__(self, path: Path | None):
        self.path = path
        self.items: list[dict[str, str]] = []
        self.error = ""
        if path and path.exists():
            try:
                if path.stat().st_size > 2_000_000:
                    raise ValueError("History is too large")
                data = json.loads(path.read_text("utf-8"))
                if not isinstance(data, list):
                    raise ValueError("Expected a list")
                for entry in data[:self.LIMIT]:
                    if (not isinstance(entry, dict)
                            or any(not isinstance(entry.get(key), str) for key in ("expression", "value", "display", "time"))
                            or any(len(value) > 2000 for value in entry.values() if isinstance(value, str))):
                        raise ValueError("Invalid history entry")
                self.items = data[:self.LIMIT]
            except (OSError, ValueError, UnicodeError):
                self.error = "Saved history could not be read. Your history file has been kept."

    def add(self, expression: str, value: str, display: str) -> None:
        self.items.insert(0, {"expression": expression, "value": value, "display": display,
                              "time": datetime.now().astimezone().isoformat(timespec="seconds")})
        del self.items[self.LIMIT:]
        self.save()

    def clear(self) -> None:
        self.items.clear()
        # A deliberate clear is allowed to reset an unreadable history file.
        self.error = ""
        self.save()

    def save(self) -> None:
        if self.path is None or self.error.startswith("Saved history could not be read"):
            return
        temporary = None
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            descriptor, temporary = tempfile.mkstemp(prefix="history-", suffix=".tmp", dir=self.path.parent)
            with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
                json.dump(self.items, stream, ensure_ascii=False, indent=2)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary, self.path)
            self.error = ""
        except OSError:
            self.error = "History is available for this session, but could not be saved."
        finally:
            if temporary and Path(temporary).exists():
                try:
                    Path(temporary).unlink(missing_ok=True)
                except OSError:
                    pass
