from pathlib import Path
from dataclasses import asdict
import json
import os
import re
import shutil
import threading
import time
from .classify import analyse_file, file_kind
from .drives import available_for_read, validate_destination
from .engine import PhotoRecProcess, locate_photorec
from .models import JobConfig, now
from .store import Store, safe_job_path


def safe_filename(name):
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', name).strip(' .')[:160] or 'recovered-file'
    if name.split('.')[0].upper() in {'CON', 'PRN', 'AUX', 'NUL', *(f'COM{i}' for i in range(1, 10)), *(f'LPT{i}' for i in range(1, 10))}:
        name = '_' + name
    return name


def output_folder(record):
    category = record.effective_category
    if record.duplicate_of and not record.manual_category:
        return Path('Duplicates') / record.kind
    if category in ('Personal photos', 'Thumbnails', 'Screenshots & graphics'):
        return Path('Photos') / category
    if category in ('Needs review', 'Damaged'):
        return Path(category) / record.kind
    return Path(category)


def copy_atomic(source, target, cancelled=lambda: False, pause=lambda: None):
    source, target = Path(source), Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(target.name + '.partial')
    try:
        with source.open('rb') as src, tmp.open('wb') as dst:
            while block := src.read(1024 * 1024):
                pause()
                if cancelled():
                    raise InterruptedError('Stopped')
                dst.write(block)
            dst.flush()
            os.fsync(dst.fileno())
        shutil.copystat(source, tmp)
        os.replace(tmp, target)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


class RecoverySession:
    """One background job, single SQLite writer, small UI event payloads."""
    def __init__(self, config, event=lambda *_: None, binary=None, root=None, finish_only=False):
        self.config = config
        self.event = event
        self.binary = binary
        self.root = Path(root) if root else None
        self.finish_only = finish_only
        self.stop_event = threading.Event()
        self.pause_event = threading.Event()
        self.engine = None
        self.store = None
        self.seen = {}
        self.processed = {}
        self.hashes = {}
        self.similar = {}
        self.similar_bands = {}
        self.total = 0
        self.bytes_saved = 0
        self.skipped = 0
        self.last_progress = 0.0

    def pause(self, paused):
        # Process controls occur inside worker thread to avoid UI/stop races.
        self.pause_event.set() if paused else self.pause_event.clear()

    def stop(self):
        self.stop_event.set()
        self.pause_event.clear()

    def wait_if_paused(self):
        while self.pause_event.is_set() and not self.stop_event.is_set():
            if self.engine:
                self.engine.set_paused(True)
            time.sleep(.1)
        if self.engine and self.engine.paused:
            self.engine.set_paused(False)

    def progress(self, text, force=False):
        if force or time.monotonic() - self.last_progress > .25:
            self.last_progress = time.monotonic()
            self.event('progress', {'text': text, 'count': self.total, 'bytes': self.bytes_saved, 'skipped': self.skipped})

    def run(self):
        state = 'Failed'
        try:
            if not self.finish_only:
                dest = validate_destination(self.config, Path(__file__).resolve().parent.parent)
                if self.config.mode == 'deep':
                    self.binary = self.binary or locate_photorec()
                if self.root is None:
                    self.root = dest / ('Recovery-' + self.config.created[:10] + '-' + self.config.job_id)
                    self.root.mkdir(parents=True, exist_ok=False)
                elif not self.root.exists():
                    self.root.mkdir(parents=True, exist_ok=False)
                self.config.save(self.root)
            elif not self.root or not (self.root / 'job.json').is_file():
                raise ValueError('Choose an existing recovery job.')
            for name in ('raw', 'Files', '.previews'):
                (self.root / name).mkdir(exist_ok=True)
            self.store = Store(self.root)
            self.store.set_state('status', 'Sorting' if self.finish_only else 'Running')
            for rec in self.store.records():
                self.hashes.setdefault(rec.sha256, rec.source)
                self._index_similarity(rec)
                self.total += 1
                self.bytes_saved += rec.size
            self.event('started', str(self.root))
            if self.finish_only:
                self._scan_recovered(final=True)
            elif self.config.mode == 'folder':
                self._organise_folder()
            else:
                self.engine = PhotoRecProcess(self.binary, self.config, self.root)
                self.engine.start(self.stop_event.is_set)
                while self.engine.poll() is None:
                    self.wait_if_paused()
                    if self.stop_event.is_set():
                        break
                    self._scan_recovered(final=False)
                    self.progress('Scanning drive · organising completed files')
                    self.stop_event.wait(.6)
                if self.stop_event.is_set():
                    self.engine.stop()
                else:
                    self.engine.check_finished()
                    self.progress('Scan finished · completing file checks', True)
                    self._scan_recovered(final=True)
            if self.stop_event.is_set():
                state = 'Stopped'
            elif self.finish_only:
                state = 'Sorting finished · scan completeness unchanged'
            else:
                state = 'Completed'
            self.store.set_state('status', state)
            self.store.set_state('finished', now())
            self.store.set_state('skipped', self.skipped)
            self.store.report()
            self.event('finished', {'status': state, 'root': str(self.root), 'errors': self.store.error_count()})
        except InterruptedError:
            if self.engine:
                self.engine.stop()
            if self.store:
                self.store.set_state('status', 'Stopped')
                self.store.report()
            self.event('finished', {'status': 'Stopped', 'root': str(self.root or ''), 'errors': self.store.error_count() if self.store else 0})
        except Exception as e:
            if self.engine:
                self.engine.stop()
            if self.store:
                self.store.set_state('status', 'Failed')
                self.store.error('Recovery', str(e))
                self.store.report()
            self.event('error', str(e))
        finally:
            if self.engine:
                self.engine.stop()
            if self.store:
                self.store.close()

    def _organise_folder(self):
        def onerror(error):
            self.store.error(error.filename or 'Folder', str(error))
        for parent, dirs, names in os.walk(self.config.source, followlinks=False, onerror=onerror):
            dirs[:] = [d for d in dirs if not Path(parent, d).is_symlink()]
            for name in names:
                self.wait_if_paused()
                if self.stop_event.is_set():
                    return
                path = Path(parent) / name
                if path.is_symlink():
                    continue
                photorec_folder = bool(re.fullmatch(r'(recup_dir|recovered)\.\d+', path.parent.name, re.I))
                self._process_file(path, photorec=photorec_folder)
                self.progress('Copying and organising personal files')

    def _scan_recovered(self, final):
        active = self.engine.active_files() if self.engine else set()
        if active is None and not final:
            return
        for directory in (self.root / 'raw').glob('recovered.*'):
            if not directory.is_dir() or directory.is_symlink():
                continue
            for path in directory.iterdir():
                self.wait_if_paused()
                if self.stop_event.is_set():
                    return
                if not path.is_file() or path.is_symlink() or path.name in ('report.xml', 'photorec.ses'):
                    continue
                try:
                    st = path.stat()
                except OSError:
                    continue
                stamp = (st.st_size, st.st_mtime_ns)
                if self.processed.get(str(path)) == stamp:
                    continue
                before = self.seen.get(str(path))
                self.seen[str(path)] = stamp
                if not final and (stamp != before or str(path.resolve()) in active or not available_for_read(path)):
                    continue
                old = self.store.get(str(path))
                if old and (old.size, old.mtime_ns) == stamp:
                    continue
                self._process_file(path, photorec=True)
                if self.seen.get(str(path)) == stamp:
                    self.processed[str(path)] = stamp

    def _index_similarity(self, rec):
        if not rec.image_hash or not rec.width or not rec.height:
            return
        self.similar[rec.source] = rec
        # Four 16-bit bands limit candidate lookups on large jobs.
        for index in range(4):
            key = (index, rec.image_hash[index * 4:(index + 1) * 4])
            self.similar_bands.setdefault(key, []).append(rec.source)

    def _find_similar(self, rec):
        if not rec.image_hash or not rec.width or not rec.height:
            return ''
        candidates = set()
        for index in range(4):
            key = (index, rec.image_hash[index * 4:(index + 1) * 4])
            candidates.update(self.similar_bands.get(key, [])[-400:])
        for source in candidates:
            other = self.similar[source]
            if abs(rec.width / rec.height - other.width / other.height) > .03:
                continue
            if (int(rec.image_hash, 16) ^ int(other.image_hash, 16)).bit_count() <= 4:
                # Similarity is a review hint only; never an automatic duplicate decision.
                return other.output
        return ''

    def _process_file(self, path, photorec):
        try:
            kind = file_kind(path)
            if kind not in self.config.categories:
                self.skipped += 1
                return
            old = self.store.get(str(path))
            st = path.stat()
            if old and (old.size, old.mtime_ns) == (st.st_size, st.st_mtime_ns) and safe_job_path(self.root, old.output).is_file():
                return
            rec = analyse_file(path, self.root / '.previews', organise_photos=self.config.organise_photos,
                               photorec=photorec, cancelled=self.stop_event.is_set)
            if not rec:
                return
            self.wait_if_paused()
            if self.stop_event.is_set():
                raise InterruptedError('Stopped')
            if self.config.duplicates:
                first_source = self.hashes.get(rec.sha256)
                if first_source and first_source != rec.source:
                    first = self.store.get(first_source)
                    if first:
                        rec.duplicate_of = first.output
                        rec.reason += ' Exact byte-for-byte duplicate of another recovered file.'
            rec.similar_to = self._find_similar(rec)
            if old:
                rec.manual_category = old.manual_category
            # Unique source suffix retains distinct duplicates without name collisions.
            import hashlib
            source_id = hashlib.sha256(str(path).encode()).hexdigest()[:10]
            filename = f'{source_id}_{safe_filename(rec.name)}'
            target = self.root / 'Files' / output_folder(rec) / filename
            needed = rec.size + 64 * 1024 * 1024
            if shutil.disk_usage(self.root).free < needed:
                raise OSError('Destination is nearly full. Stop and choose a drive with more free space.')
            copy_atomic(path, target, self.stop_event.is_set, self.wait_if_paused)
            after = path.stat()
            if (after.st_size, after.st_mtime_ns) != (rec.size, rec.mtime_ns):
                target.unlink(missing_ok=True)
                self.seen.pop(str(path), None)
                return  # Recovery source changed during checking; retry later.
            rec.output = target.relative_to(self.root).as_posix()
            if rec.thumbnail:
                rec.thumbnail = Path(rec.thumbnail).relative_to(self.root).as_posix()
            self.store.put(rec)
            self.hashes.setdefault(rec.sha256, rec.source)
            self._index_similarity(rec)
            if old:
                self.bytes_saved -= old.size
            else:
                self.total += 1
            self.bytes_saved += rec.size
            self.event('file', asdict(rec))
        except InterruptedError:
            raise
        except OSError as e:
            if getattr(e, 'errno', None) == 28 or 'nearly full' in str(e):
                raise
            self.store.error(path, str(e))
        except Exception as e:
            self.store.error(path, f'{type(e).__name__}: {e}')
