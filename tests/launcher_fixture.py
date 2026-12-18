"""Executable CLI fixture. It deliberately contains no compiled-UI text marker."""
from pathlib import Path

APPS = {
    'pupster-photo':'Pupster Photo', 'pupster-vector':'Pupster Vector', 'pupster-film':'Pupster Film',
    'pupster-light':'Pupster Light', 'pupster-pdf':'Pupster PDF', 'pupster-effects':'Pupster Effects',
    'pupster-design':'Pupster Design', 'pupster-writer':'Pupster Writer', 'pupster-slides':'Pupster Slides',
    'pupster-sheets':'Pupster Sheets', 'pupster-cad':'Pupster CAD', 'pupster-sound':'Pupster Sound',
    'pupster-ocr':'Pupster OCR', 'pupster-pos':'Pupster POS', 'pupster-hq':'Pupster HQ', 'pupster-assistant':'Pupster Assistant',
}


def write_launcher(path, version='0.7.0', apps=None, reported_path=None, duplicate=False):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    names = APPS if apps is None else apps
    path.write_text('''#!/usr/bin/env python3
import sys
from pathlib import Path
version = VERSION
apps = APPS
tab = chr(9)
if sys.argv[1:] == ['--version']:
    print('Pupster' + ' Launcher ' + version)
elif sys.argv[1:] == ['--pupster-info']:
    Path(sys.argv[0] + '.called').write_text('diagnostic called')
    print('pupster-info' + tab + '1')
    print('version' + tab + version)
    print('executable' + tab + (REPORTED_PATH or str(Path(sys.argv[0]).resolve())))
    for key, name in apps.items():
        print('app' + tab + key + tab + name)
    if DUPLICATE:
        print('app' + tab + 'pupster-hq' + tab + 'Pupster HQ')
else:
    sys.exit(2)
'''.replace('VERSION', repr(version)).replace('APPS', repr(names))
         .replace('REPORTED_PATH', repr(reported_path)).replace('DUPLICATE', repr(duplicate)))
    path.chmod(0o755)
    return path
