from dataclasses import dataclass, field, asdict
from pathlib import Path
import json
import os
import uuid
from datetime import datetime, timezone


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def human_size(n):
    n = float(n)
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if abs(n) < 1024 or unit == "TB":
            return f"{n:,.0f} {unit}" if unit == "B" else f"{n:,.1f} {unit}"
        n /= 1024


@dataclass
class Drive:
    path: str
    label: str
    size: int = 0
    formats: str = "Unknown"
    number: int = -1
    mounts: list[str] = field(default_factory=list)
    system: bool = False
    readonly: bool = False


@dataclass
class JobConfig:
    source: str
    destination: str
    mode: str = "deep"  # deep: PhotoRec, folder: copy accessible personal files
    categories: list[str] = field(default_factory=lambda: ["Photos", "Videos", "Music", "Documents", "Other"])
    organise_photos: bool = True
    duplicates: bool = True
    source_number: int = -1
    source_label: str = ""
    job_id: str = field(default_factory=lambda: uuid.uuid4().hex[:12])
    created: str = field(default_factory=now)

    def save(self, root: Path):
        temp = root / "job.json.tmp"
        temp.write_text(json.dumps(asdict(self), indent=2), encoding="utf-8")
        os.replace(temp, root / "job.json")

    @classmethod
    def load(cls, root: Path):
        data = json.loads((root / "job.json").read_text(encoding="utf-8"))
        return cls(**data)


@dataclass
class FileRecord:
    source: str
    name: str
    kind: str
    category: str
    size: int
    mtime_ns: int
    sha256: str = ""
    image_hash: str = ""
    width: int = 0
    height: int = 0
    camera: str = ""
    date_taken: str = ""
    status: str = "Not validated"
    reason: str = ""
    output: str = ""
    thumbnail: str = ""
    duplicate_of: str = ""
    similar_to: str = ""
    manual_category: str = ""

    @property
    def effective_category(self):
        return self.manual_category or ('Duplicates' if self.duplicate_of else self.category)
