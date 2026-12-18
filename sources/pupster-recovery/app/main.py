"""Entry point for source and portable Windows distributions."""
import sys
import traceback
from pathlib import Path
import platform

# The app launches in isolated mode and never relies on global Python packages.
APP_ROOT = Path(__file__).resolve().parent
MAC_PACKAGES = APP_ROOT.parent / 'packages'
if MAC_PACKAGES.is_dir():
    machine = 'arm64' if platform.machine().lower() in ('arm64', 'aarch64') else 'intel'
    sys.path[:0] = [str(APP_ROOT), str(MAC_PACKAGES / machine), str(MAC_PACKAGES / 'common')]
elif str(APP_ROOT) not in sys.path:
    sys.path.insert(0, str(APP_ROOT))


def main():
    if '--self-test' in sys.argv[1:]:
        from recovery.selftest import run
        return run()
    from recovery.ui import run_app
    return run_app()


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception:
        error = traceback.format_exc()
        print(error, file=sys.stderr)
        if sys.platform == 'win32':
            import ctypes
            ctypes.windll.user32.MessageBoxW(None, error[-4000:], 'Recovery could not start', 0x10)
        raise
