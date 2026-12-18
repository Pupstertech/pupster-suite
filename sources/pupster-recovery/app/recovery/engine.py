"""PhotoRec is an external, unmodified read-only carving engine."""
from pathlib import Path
import os
import signal
import subprocess
import threading
import time
import sys


FAMILIES = {
    'Photos': 'jpg png gif tif bmp ico crw raf rw2 orf mrw raw x3f psd psb exr wdp riff mov',
    'Videos': 'mov mov/mdat mpg mkv riff asf flv m2ts ts dv mxf r3d wtv TiVo',
    'Music': 'mp3 flac ogg riff aif ape amr au caf mid ra rm wv shn asf',
    'Documents': 'pdf doc zip txt rtf xml djv wpd wks one cwk mobi lit ps sdw',
    'Other': 'zip rar 7z tar gz bz2 xz sqlite pst db DB mdb accdb kdbx gpx stl blend dwg dxf jsonlz4 vmg',
}
# rtf is part of the txt family in PhotoRec 7.2.
FAMILIES['Documents'] = FAMILIES['Documents'].replace(' rtf', '')


def locate_photorec():
    root = Path(__file__).resolve().parent.parent
    executable = 'photorec_win.exe' if os.name == 'nt' else ('photorec' if sys.platform == 'darwin' else 'photorec_static')
    candidates = [root / 'tools' / 'testdisk-7.2' / executable, root / 'tools' / executable]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    raise FileNotFoundError('PhotoRec is missing. Restore the tools folder from the original Recovery package.')


def command_for(binary, config, root):
    families = sorted({family for category in config.categories for family in FAMILIES[category].split()})
    commands = ['partition_none', 'options', 'keep_corrupted_file', 'fileopt', 'everything', 'disable']
    for family in families:
        commands.extend([family, 'enable'])
    # Whole-disk carving cannot trust the old allocation size. A 512-byte search
    # stride avoids skipping smaller files when PhotoRec guesses a larger block.
    commands.extend(['blocksize', '512', 'wholespace', 'search'])
    return [str(binary), '/log', '/logname', str(root / 'photorec.log'), '/d',
            str(root / 'raw' / 'recovered'), '/cmd', config.source, ','.join(commands)]


class PhotoRecProcess:
    def __init__(self, binary, config, root):
        self.root = Path(root)
        self.command = command_for(binary, config, self.root)
        self.process = None
        self.paused = False
        self.reader = None
        self.output_tail = bytearray()
        self.config = config
        self.source_fd = None

    def start(self, cancelled=lambda: False):
        kwargs = dict(cwd=self.root, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                      stdin=subprocess.DEVNULL, env={**os.environ, 'TERM': 'xterm'})
        if os.name == 'nt':
            # PDCurses needs a real console; create a hidden one for this child only.
            si = subprocess.STARTUPINFO()
            si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
            si.wShowWindow = 0
            kwargs.update(startupinfo=si, creationflags=subprocess.CREATE_NEW_CONSOLE | subprocess.CREATE_NEW_PROCESS_GROUP)
        if sys.platform == 'darwin' and self.config.source_number >= 0:
            from .macos import open_source_readonly
            self.source_fd = open_source_readonly(self.config.source, cancelled)
            self.command[-2] = f'/dev/fd/{self.source_fd}'
            kwargs['pass_fds'] = (self.source_fd,)
        try:
            self.process = subprocess.Popen(self.command, **kwargs)
        except OSError as e:
            if sys.platform == 'darwin' and e.errno == 86:
                raise RuntimeError('The bundled recovery engine needs Rosetta on Apple Silicon. Run Install-Rosetta.command from this package, then retry.') from e
            if os.name == 'nt' and getattr(e, 'winerror', None) == 740:
                raise RuntimeError('Windows requires administrator permission for PhotoRec. Close the app and choose Run as administrator.') from e
            raise
        finally:
            if self.source_fd is not None:
                os.close(self.source_fd)
                self.source_fd = None
        self.reader = threading.Thread(target=self._drain, daemon=True)
        self.reader.start()

    def _drain(self):
        # Drain continuously to prevent a full pipe from blocking the recovery.
        try:
            with (self.root / 'engine-console.log').open('ab') as log:
                while chunk := self.process.stdout.read(4096):
                    log.write(chunk)
                    self.output_tail.extend(chunk)
                    if len(self.output_tail) > 32768:
                        del self.output_tail[:-32768]
        finally:
            self.process.stdout.close()

    def poll(self):
        return self.process.poll()

    def set_paused(self, paused):
        if self.poll() is not None or paused == self.paused:
            return
        import psutil
        proc = psutil.Process(self.process.pid)
        proc.suspend() if paused else proc.resume()
        self.paused = paused

    def stop(self):
        if self.process and self.poll() is None:
            self.set_paused(False)
            if os.name != 'nt':
                self.process.send_signal(signal.SIGINT)
                try:
                    self.process.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    self.process.terminate()
            else:
                # Stops this exact child, never kills processes by image name.
                self.process.terminate()
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait(timeout=5)
        if self.reader:
            self.reader.join(timeout=3)

    def active_files(self):
        if os.name == 'nt' or not self.process or self.poll() is not None:
            return set()
        if sys.platform == 'darwin':
            try:
                import psutil
                return {str(Path(item.path).resolve()) for item in psutil.Process(self.process.pid).open_files()}
            except (psutil.Error, OSError):
                # If open handles cannot be inspected, wait until the engine
                # exits rather than analysing potentially unfinished files.
                return None
        # Linux-only integration test protection; Windows uses exclusive-open checks.
        active = set()
        for fd in Path(f'/proc/{self.process.pid}/fd').glob('*'):
            try:
                active.add(str(fd.resolve(strict=True)))
            except OSError:
                pass
        return active

    def check_finished(self):
        if self.reader:
            self.reader.join(timeout=3)
        console = bytes(self.output_tail).decode(errors='replace')
        logpath = self.root / 'photorec.log'
        log = logpath.read_text(errors='replace')[-32768:] if logpath.exists() else ''
        bad = ['syntax error', 'unable to open', 'no space left', 'cannot create', "can't create", 'permission denied',
               'read error', 'write error', 'error opening terminal']
        if self.poll() != 0 or any(s in (log + console).lower() for s in bad):
            raise RuntimeError('PhotoRec did not complete successfully. Partial files are preserved. '
                               'See photorec.log and engine-console.log in the job folder.')
        if 'PhotoRec exited normally.' not in log or 'sectors contain unknown data' not in log:
            raise RuntimeError('Recovery completion could not be confirmed. Partial files are preserved; check the engine logs.')
