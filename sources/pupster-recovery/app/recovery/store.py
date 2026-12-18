from dataclasses import asdict, fields
from pathlib import Path
import csv
import json
import os
import sqlite3
from .models import FileRecord, now


class Store:
    def __init__(self, root):
        self.root = Path(root)
        self.db = sqlite3.connect(self.root / 'catalog.sqlite', timeout=15)
        self.db.row_factory = sqlite3.Row
        self.db.execute('PRAGMA journal_mode=WAL')
        self.db.execute('PRAGMA busy_timeout=15000')
        self.db.execute('CREATE TABLE IF NOT EXISTS files (source TEXT PRIMARY KEY, data TEXT NOT NULL)')
        self.db.execute('CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
        self.db.execute('CREATE TABLE IF NOT EXISTS errors (time TEXT, path TEXT, message TEXT)')
        self.db.commit()

    def close(self):
        self.db.close()

    def put(self, rec):
        self.db.execute('INSERT INTO files(source,data) VALUES(?,?) ON CONFLICT(source) DO UPDATE SET data=excluded.data',
                        (rec.source, json.dumps(asdict(rec))))
        self.db.commit()

    def get(self, source):
        row = self.db.execute('SELECT data FROM files WHERE source=?', (source,)).fetchone()
        return FileRecord(**json.loads(row[0])) if row else None

    def records(self):
        return [FileRecord(**json.loads(row[0])) for row in self.db.execute('SELECT data FROM files ORDER BY rowid')]

    def set_state(self, key, value):
        self.db.execute('INSERT INTO state VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', (key, str(value)))
        self.db.commit()

    def get_state(self, key, default=''):
        row = self.db.execute('SELECT value FROM state WHERE key=?', (key,)).fetchone()
        return row[0] if row else default

    def error(self, path, message):
        self.db.execute('INSERT INTO errors VALUES(?,?,?)', (now(), str(path), str(message)))
        self.db.commit()

    def error_count(self):
        return self.db.execute('SELECT count(*) FROM errors').fetchone()[0]

    def report(self, target=None):
        target = Path(target or self.root / 'recovery-report.csv')
        temp = target.with_suffix(target.suffix + '.tmp')
        names = [f.name for f in fields(FileRecord)]
        with temp.open('w', newline='', encoding='utf-8-sig') as f:
            writer = csv.DictWriter(f, names)
            writer.writeheader()
            for rec in self.records():
                data = asdict(rec)
                # Recovered filenames and metadata are untrusted spreadsheet inputs.
                data = {k: "'" + v if isinstance(v, str) and v.lstrip().startswith(('=', '+', '-', '@')) else v
                        for k, v in data.items()}
                writer.writerow(data)
        os.replace(temp, target)
        errors = [dict(row) for row in self.db.execute('SELECT * FROM errors')]
        (self.root / 'recovery-errors.json').write_text(json.dumps(errors, indent=2), encoding='utf-8')
        return target


def safe_job_path(root, relative):
    """A catalogue must never open/export a file outside its own job folder."""
    root = Path(root).resolve()
    # Older Windows catalogues used backslashes; keep jobs portable between hosts.
    relative = relative.replace('\\', '/')
    if len(relative) >= 2 and relative[1] == ':':
        raise ValueError('Absolute Windows catalogue path is not allowed')
    result = (root / relative).resolve()
    if not relative or result == root or not result.is_relative_to(root):
        raise ValueError('Invalid catalogue file path')
    return result
