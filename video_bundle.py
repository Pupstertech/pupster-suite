"""Reuse the tested Video app during a later full Suite build. Never rebuild VLC."""
from pathlib import Path
import plistlib
import subprocess
import os
import shutil
import tempfile


def stage_video(root, stage):
    root, stage = Path(root), Path(stage)
    cached = root / 'build-cache/pupster-video/Pupster Video.app'
    if not cached.is_dir():
        raise RuntimeError('The tested Pupster Video cache is missing. Run Install-Pupster-Video-Mac.command again before building the full suite.')
    subprocess.run(['/usr/bin/codesign', '--verify', '--deep', '--strict', str(cached)], check=True)
    destination = stage / 'Apps/Pupster Video.app'
    destination.parent.mkdir(parents=True, exist_ok=True)
    # Copy into a clean directory so an older bundle cannot leave stale signed
    # resources behind. This path is a generated Suite build output only.
    with tempfile.TemporaryDirectory(prefix='.pupster-video-', dir=str(destination.parent)) as temporary:
        staged = Path(temporary) / 'Pupster Video.app'
        subprocess.run(['/usr/bin/ditto', str(cached), str(staged)], check=True)
        subprocess.run(['/usr/bin/codesign', '--verify', '--deep', '--strict', str(staged)], check=True)
        if destination.exists():
            shutil.rmtree(destination)
        os.replace(staged, destination)
    with (cached / 'Contents/Info.plist').open('rb') as stream:
        version = plistlib.load(stream)['CFBundleShortVersionString']
    return {'path': 'Apps/Pupster Video.app', 'version': version, 'name': 'Pupster Video'}
