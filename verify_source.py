#!/usr/bin/env python3
"""Audit the active Pupster source and official logo without opening user data."""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import shutil
import sys

ROOT=Path(__file__).resolve().parent
CODE_SUFFIXES={'.rs','.py','.js','.mjs','.ts','.tsx','.html','.css','.toml','.json','.yml','.yaml','.sh','.ps1','.plist','.in','.wxs'}

def main():
    release=json.loads((ROOT/'pupster-release.json').read_text())
    retired=[term for term in (ROOT/'compatibility/retired-branding.bin').read_bytes().split(b'\0') if term]
    checked=0
    for file in ROOT.rglob('*'):
        relative=file.relative_to(ROOT)
        if any(part in ['Licences','contributors','target','node_modules','build-cache','build-inputs','dist','.git','__pycache__'] or part.endswith('-backups') or part.startswith('Pupster-Packages-') for part in relative.parts):continue
        if not file.is_file() or file.suffix not in CODE_SUFFIXES:continue
        content=file.read_bytes().lower()
        if any(term in content for term in retired):raise RuntimeError('An active code file contains a retired brand: '+str(relative))
        if any(term.decode() in str(relative).lower() for term in retired):raise RuntimeError('An active source path contains a retired brand: '+str(relative))
        checked+=1
    products=json.loads((ROOT/'products.json').read_text())
    ids={product['id'] for product in products}
    if len(ids)!=13 or any(not identity.startswith('pupster-') for identity in ids):raise RuntimeError('The native Pupster catalogue is incomplete.')
    for product in products:
        source=ROOT/'sources'/product['folder']
        if not source.is_dir() or not product['name'].startswith('Pupster '):raise RuntimeError('Invalid Pupster app entry.')
    app=ROOT/'sources/pupster-assistant'
    html=(app/'public/index.html').read_text()
    if not re.search(r'<img[^>]+src="/pupster-logo.png"[^>]+alt="Pupster logo"',html):raise RuntimeError('The official Pupster sidebar logo is missing.')
    logo=app/'public/pupster-logo.png'
    if hashlib.sha256(logo.read_bytes()).hexdigest()!=release['logo_sha256']:raise RuntimeError('The Pupster logo differs from the supplied mark.')
    if 'pupster-launcher' not in ids:raise RuntimeError('The renamed launcher is missing.')
    cargo=shutil.which('cargo')
    if cargo:
        for product in products:
            subprocess.run([cargo,'+1.95.0','metadata','--no-deps','--offline','--format-version','1'],cwd=ROOT/'sources'/product['folder'],check=True,stdout=subprocess.DEVNULL)
    print('Pupster source audit passed:',checked,'code files; 13 native workspaces; official sidebar logo verified.')

if __name__=='__main__':
    try:main()
    except (OSError,ValueError,RuntimeError,subprocess.CalledProcessError) as error:
        print('Pupster source audit failed:',error,file=sys.stderr);sys.exit(1)
