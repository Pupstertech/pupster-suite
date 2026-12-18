"""Recovery test using only the bundled synthetic disk image."""
import hashlib
import os
from pathlib import Path
import sys
from . import APP_NAME, __version__
from .models import JobConfig
from .store import Store, safe_job_path
from .worker import RecoverySession


def run():
    from PySide6.QtCore import qVersion
    from PySide6.QtWidgets import QApplication
    from PySide6.QtMultimedia import QMediaPlayer
    from PySide6.QtPdf import QPdfDocument
    app = QApplication.instance() or QApplication([])
    print(f'{APP_NAME} {__version__} self-test (synthetic image only)', flush=True)
    print('Python:', sys.version.split()[0], 'Qt:', qVersion(), flush=True)
    root = Path(__file__).resolve().parents[1]
    image = root / 'samples/Sample-recovery.img'
    before = hashlib.sha256(image.read_bytes()).hexdigest()
    state = (Path.home() / 'Library/Application Support/Pupster Recovery' if sys.platform == 'darwin' else
             Path(os.environ.get('LOCALAPPDATA', Path.home())) / 'RecoveryPreview')
    events = []
    def event(kind, value):
        events.append((kind, value))
        if kind in ('started', 'finished', 'error'): print(kind, value, flush=True)
    session = RecoverySession(JobConfig(str(image), str(state / 'SelfTest'), source_label='Synthetic self-test'), event)
    session.run()
    if not events or events[-1][0] != 'finished' or events[-1][1]['status'] != 'Completed':
        raise RuntimeError('The recovery test did not finish. See the error and job logs above.')
    store = Store(session.root)
    try:
        records = store.records()
        if not {'Photos', 'Music', 'Documents'} <= {r.kind for r in records}:
            raise RuntimeError('Not all expected sample file types were recovered.')
        if store.error_count() or not all(safe_job_path(session.root, r.output).is_file() for r in records):
            raise RuntimeError('Recovered sample files failed validation.')
        if before != hashlib.sha256(image.read_bytes()).hexdigest():
            raise RuntimeError('The source sample changed.')
        print(f'PASS: {len(records)} sample files recovered and organised; source unchanged.', flush=True)
        print('Result folder:', session.root, flush=True)
        print('This test does not scan any physical drive.', flush=True)
    finally:
        store.close()
    return 0
